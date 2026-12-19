---
section: '09.07'
title: 'The host interface and the file session'
lifecycle: published
tags: [decisions, host, file]
key_files:
  - packages/host-api/src/host-api.ts
  - apps/desktop/src/main/file-host.ts
  - apps/desktop/src/main/file-event-log.ts
  - packages/renderer/src/session/file-session.ts
  - packages/renderer/src/session/budget-document.ts
  - packages/renderer/src/session/document-controller.ts
  - packages/renderer/src/session/open-budget.ts
  - apps/desktop/src/main/menu-template.ts
  - apps/desktop/src/main/menu-automation.ts
  - apps/desktop/src/main/dropped-files.ts
  - apps/desktop/src/preload/file-drops.ts
---

> Decisions AD-19. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md). Saving, locks and backups behind it are in [09_06_backups_and_locking.md](09_06_backups_and_locking.md).

## AD-19. The platform is one interface: HostApi and FileStore

_Context._ The renderer and the core must not depend on Electron, so the host can change without touching them. A dependency rule enforces it: only `apps/desktop` imports Electron, and the renderer reaches the host through one global, `window.folioHost`, which a mock `HostApi` already stands in for in tests. Replacing the shell means writing another `HostApi` (file work, locks, backups, menus, file drops, logging, hardening, serving the page with its content-security nonce, the automation hook and packaging) and rebuilding the end-to-end and privacy-capture harnesses; the renderer and the core need no code change. A read-only web build and a server-backed store would be further implementations of the same interface.

_Decision._ The renderer reaches the operating system only through a `HostApi` defined in the `host-api` package: open and save dialogs, reading and writing file bytes, an atomic save, lock acquire and release with stale-lock detection, backups and the newest backup of a file, app-data settings, a closed list of file events for the log, native menu events, file-drop events, reveal in folder and quit. Electron implements it with a preload bridge and main-process handlers; the renderer sees only that interface. Budget storage sits behind a narrower `FileStore` (open, save, lock, back up, newest backup) so the data source can change without touching the screens.

- _Desktop._ The main process does the file work: write a temporary file, flush, rename over the target (AD-12). A native file drop event supplies paths for CSV import. The core runs in the renderer's main thread; file bytes pass over the bridge. A worker stays possible because the core has no DOM or Node dependency, and the performance initiative can decide it with real 10-year measurements (decided at the scaffold, 2026-11-13).
- _Web, later and read-only first._ A browser implementation reads a `.folio` file picked with a plain file input and parses it locally with no upload, so it works in every browser without the File System Access API. There is no save, no lock and no native menu there.
- _Server backend, later._ A household-hosted server is another `FileStore` implementation, opt-in and controlled by the household. It is not built and not designed in v1; the interface is the only preparation, and the data layer avoids assuming a local file where that costs nothing. When it arrives, H1.12 is reworded, the content security policy allows exactly that origin, and the AD-18 capture allowlists it.
- _Mobile, later._ A wrapper around the same renderer is possible. It is not evaluated.

## The file session

The renderer opens and saves through one `FileSession` (`packages/renderer/src/session/`), which wraps `FileStore`, the codec and the lock so screens never see bytes or stamps. `create` asks for a location with the save dialog, takes the lock, writes an empty budget with the modules it was given switched on and backs it up, so the file exists, is locked and is safe before the first edit. `open` takes the lock, reads and decodes, then backs up the bytes it read; a file that fails to decode is never backed up, so a damaged file cannot push good backups out of the rotation. The previous file is released only when the new one has opened. Every failure is a typed value with a plain message that repeats nothing from the file (`session-messages.ts`). The text is kept in that one module as fixed sentences with at most a computer name as a parameter, so it can be translated later without touching the session logic (localization is not planned yet). A damaged file offers its newest backup through `latestBackup`, which the main process grants for reading only; `openBackup` opens it bound to the damaged file, so a save replaces it. `save` passes the stamp from the last read and turns `changedOnDisk` into the warning of AD-12, never an overwrite. Decode failures and other outcomes reach the log through `HostApi.logFileEvent`: a closed list of events (a code, a count, a flag), so a log line cannot carry a name, a path or an amount whatever the page sends. A save logs what started it (`SAVE_TRIGGER`: autosave, manual, close, a month change, an import or setup) at Info, and a save that wrote nothing logs that trigger and the reason (`SAVE_REFUSAL_REASON`) at Warn. Host error codes (`HOST_ERROR_CODE`), the file format's failure codes (`DECODE_FAILURE_CODE`), the file event kinds and open failure reasons (`FILE_EVENT_KIND`, `OPEN_FAILURE_REASON`) and the session's failure kinds are named constants that code, messages and tests refer to by name, and the main process keeps one map of event kind to log level, text and fields (`FILE_EVENT_LOG`), which its tests read.

## The open budget

`createBudgetDocument` holds the model of the open file in a core store, changes it only through `applyCommand` and saves through the file session, so screens read one store and call `dispatch` and `save`. It is dirty after any command that succeeded, and clean again after a save only if the model did not change while the save ran. Account parts of the file carry a starting balance, or null when none was entered (AD-4).

`createDocumentController` holds the one open document for the app. Its `createBudget` makes a new file through the session, applies the commands the setup dialog produced and saves. When the save fails the file stays open and unsaved, and `retrySave` writes it again without asking for a location a second time. `subscribe` reports when another document becomes the open one, and `watchOpenBudget` joins that with the document's own store into one source for `useSyncExternalStore`, so a page such as Accounts re-renders on a command or a newly opened file through the `useOpenBudget` hook.

## Menus and file drops

Windows and Linux have no menu bar; the hamburger menu in the page (H1.14) is the menu. macOS gets a native menu, kept to the minimum of H1.16 for now (`buildMacMenuTemplate`: Folio with About, Settings and Quit; File with Save, for Cmd+S; Edit with Undo and Redo as Folio commands and the system cut, copy, paste and select-all roles). The other file commands (New, Open, Save As, Close file, Import CSV) join when files can be opened. Folio commands go to the focused window (the only window, when none is focused) as `MenuCommand`s and reach the page through `HostApi.onMenuCommand`, the same door the hamburger menu uses. Undo and Redo are not system roles because they change the budget; the page decides when a focused text field takes them instead. The macOS daily run clicks every Folio menu item through the automation commands and checks that each command reaches the page, and reads the shortcuts from the built menu; real key presses on the shortcuts are not in the regular run (a page-level key event does not reach the native menu). A one-off run on 2026-11-26 showed a hosted macOS runner does let `osascript` and System Events press Cmd+S, Cmd+Z, Cmd+Shift+Z and Cmd+, and that each reaches the page; the experiment was then removed, and can be recovered from the history of the pull request that added it.

Dropped files: the sandboxed page cannot read a dropped file's path, so the preload watches the window for a drop the user made (a trusted event; a script's synthetic drop is ignored), reads each file's real path with `webUtils.getPathForFile`, and tells the main process. The main process keeps only absolute paths of `.csv` files (at most 50), grants them like dialog results, logs the counts, and sends the references back to the page through `HostApi.onFilesDropped`. _Known conflict._ The preload cancels the browser's default for any drag that carries files (otherwise the window would navigate to the file), and it does not stop the event, so a drop zone in the page still sees it, but without a path. Drags inside the page carry no files, so in-page drag and drop (for example reordering) is unaffected; a page feature that wants to accept files must use `onFilesDropped`, not the DOM `File` objects.

_Consequences._ Every feature that touches the file system or the OS goes through the interface and has a mock. The Tauri slice showed a second host can be written in about a hundred lines of Rust plus a thin adapter, which is the check that the boundary holds.
