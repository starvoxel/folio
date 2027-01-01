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
  - packages/renderer/src/session/save-timing.ts
  - packages/renderer/src/modules/household/transfer-matching.ts
  - packages/renderer/src/modules/household/transfer-refusal.ts
  - packages/renderer/src/session/save-coordinator.ts
  - packages/renderer/src/session/save-encoder.ts
  - packages/renderer/src/session/save-worker.ts
  - apps/desktop/src/main/menu-template.ts
  - apps/desktop/src/main/menu-automation.ts
  - apps/desktop/src/main/dropped-files.ts
  - apps/desktop/src/preload/file-drops.ts
  - packages/renderer/src/modules/household/import/use-file-drag.ts
  - apps/desktop/src/main/close-guard.ts
---

> Decisions AD-19. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md). Saving, locks and backups behind it are in [09_06_backups_and_locking.md](09_06_backups_and_locking.md).

## AD-19. The platform is one interface: HostApi and FileStore

_Context._ The renderer and the core must not depend on Electron, so the host can change without touching them. A dependency rule enforces it: only `apps/desktop` imports Electron.

_Decision._ The renderer reaches the operating system only through `HostApi`, defined in the `host-api` package and found at one global, `window.folioHost`. Budget storage sits behind the narrower `FileStore`, so the data source can change without touching the screens.

```mermaid
classDiagram
    class FileStore {
        <<interface>>
        open, save
        lock, unlock
        backUp, latestBackup
    }
    class HostApi {
        <<interface>>
        dialogs, file bytes, atomic save
        locks, backups
        machine settings, file event log
        menu commands, file drops
        reveal in folder, quit, close guard
    }
    class FileSession {
        create, open, openBackup
        save, close
    }
    FileSession --> FileStore : budget files
    FileStore ..> HostApi : adapter over
    Electron ..|> HostApi : preload bridge and main process
    MockHost ..|> HostApi : tests
    BrowserHost ..|> HostApi : planned
```

- _Browser host, planned, read-only_ ([Electron foundations](../../plans/electron-foundations.md), milestone 5). It reads a `.folio` file picked with a plain file input and parses it locally with no upload, so it works in every browser without the File System Access API. There is no save, no lock and no native menu there.
- _Where the core runs._ On the renderer's main thread, except the encoding of a save, which runs in a worker (H1.6.5). Opening still decodes on the main thread. Moving more into a worker stays possible because the core has no DOM or Node dependency.

_Consequences._ Every feature that touches the file system or the OS goes through the interface and has a mock. Electron does not implement reveal in folder yet. Replacing the shell means writing another `HostApi`, serving the page with its content-security nonce, hardening, the automation hook, packaging, and rebuilding the end-to-end and privacy-capture harnesses; the renderer and the core need no code change. The Tauri slice showed a second host can be written in about a hundred lines of Rust plus a thin adapter, which is the check that the boundary holds.

## The file session

The renderer creates, opens and saves through one `FileSession`, which wraps the file store, the codec and the lock, so screens never see bytes or stamps. Creating asks for a location, takes the lock, writes an empty budget and backs it up, so the file exists, is locked and is safe before the first edit.

_Opening._ The session does this today; the screens that call it are planned ([app shell plan](../../plans/app-shell-and-settings.md)):

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-196px, 21px); } .sectionTitle { transform: translate(-171px, -15px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-356px, 21px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-331px, -15px); }"}}%%
sequenceDiagram
    participant P as Page (planned)
    participant S as File session
    participant F as FileStore
    participant C as Core codec
    P->>S: open(file)
    S->>F: lock
    break held by someone else
        S-->>P: locked: the holder, and whether it is stale
    end
    S->>F: read the bytes and stamp
    S->>C: decode
    alt opened
        S->>F: back up the bytes just read
        S->>F: release the previous file
        S-->>P: the model, and any damaged lines
    else damaged
        S->>F: ask for the newest backup, readable only
        S->>F: release the lock
        S-->>P: the failure, and the backup if there is one
        opt the person opens the backup
            P->>S: openBackup(damaged file, backup)
            S-->>P: the backup's model, bound to the damaged file
        end
    end
```

- The previous file is released only when the new one has opened, unless it is the same file, which is closed first.
- A file that fails to decode is never backed up, so a damaged file cannot push good backups out of the rotation.
- A save after `openBackup` replaces the damaged file without asking. A prompt when the backup is opened, to save in its place or to a new file, is planned ([app shell plan](../../plans/app-shell-and-settings.md), milestone 5). A file from a newer version gets no backup offer.
- `changedOnDisk` on a save becomes the warning of AD-12, never an overwrite.
- Every failure is a typed value with a fixed sentence that takes at most a computer name (`session-messages.ts`), so it repeats nothing from the file and can be translated.

_The log._ Outcomes reach the log only as `FileEvent`s, a closed list of codes, counts and flags, so a log line cannot carry a name, a path or an amount whatever the page sends. The main process maps each kind to a level and text (`FILE_EVENT_LOG`).

| Event                                                                                                                       | Level |
| --------------------------------------------------------------------------------------------------------------------------- | ----- |
| Created, opened, saved (with what started the save)                                                                         | Info  |
| Open failed, save refused (with the trigger and reason), module carried                                                     | Warn  |
| Delete of an account or observation refused by a module's reference, a transfer decision refused                            | Info  |
| Command refused because its module is off or carried: the module and the command's kind                                     | Info  |
| Module switched on or off: the module and which way                                                                         | Info  |
| Pending rows imported (how many added, replaced, cleared and left out), a pending transaction removed or kept, that refused | Info  |
| Search for transfers: how many and how long                                                                                 | Debug |
| Run of the rules on an import: rows, how many got a category, how long                                                      | Debug |
| Rules could not run; they suggest nothing, so an import still works                                                         | Warn  |
| Rule skipped, by id: its pattern is refused, or a description is too long                                                   | Warn  |
| Search for transfers failed; it suggests nothing, so an import still works                                                  | Warn  |

A module logs through the document's `report`, and a refused command is offered to each module's `logRefusals`, unless the document has logged it itself. The main process checks a command's kind by pattern, as it does module names, because it does not list the modules' commands.

## The open budget

`createBudgetDocument` holds the model of the open file in a core store. Screens read that store, change it only by dispatching commands (AD-4), and never see the file. What the save indicator shows:

```mermaid
stateDiagram-v2
    [*] --> Saved
    Saved --> Unsaved: a command succeeds
    Unsaved --> Saving: save
    Failed --> Saving: save again
    Saving --> Saved: written
    Saving --> Unsaved: edited meanwhile
    Saving --> Failed: refused or failed
```

A failure keeps showing until a save succeeds, so a refused save never looks clean.

`createDocumentController` holds the one open document and its save coordinator. When the first save of a new budget fails, the file stays open and unsaved, and `retrySave` writes it without asking for a location again. Pages follow the open budget through the `useOpenBudget` hook, which reports a command and a newly opened file alike.

### When a save runs

One save runs at a time. Requests made during one join a single follow-up, so edits made meanwhile are in the next save.

| What starts it                       | When it runs                                                                                             |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Manual, close, month change or setup | At once                                                                                                  |
| Autosave                             | The interval after the first unsaved change, and not before the minimum gap since the last save (H1.6.4) |
| After an import                      | At once, but not before the minimum gap                                                                  |

- Nothing asks for the month-change save yet; closing a month is planned.
- After a failed save the timer waits at least a whole interval, even with no gap, so a full disk is not hammered.
- When the file changed on disk or is gone, timed saves stop until a save the person asks for succeeds.
- Timed saves are held while the close prompt asks.

_Encoding in a worker._ The page sends the transactions in batches and handles what is waiting between two, because copying 30,000 at once held the page for over 100 ms. It yields by a message, not a timer, because a hidden window's timers are held back. A worker that fails, sends an unreadable reply or does not answer within a minute is given up: the waiting save fails and later ones encode on the page's thread, so a save never hangs.

### Closing with unsaved work

While there are unsaved changes or a save is running, the page turns on the close guard, and the main process holds the window's close and the app's quit:

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-176px, 21px); } .sectionTitle { transform: translate(-151px, -15px); } g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-294px, 21px); } g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-269px, -15px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-111px, 21px); } g:has(.loopText) ~ g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-86px, -15px); } .messageText:nth-of-type(2) { transform: translate(1px, 0); } .messageText:nth-of-type(3) { transform: translate(-102px, 0); } .messageText:nth-of-type(4) { transform: translate(68px, 0); } .messageText:nth-of-type(6) { transform: translate(-74px, 0); } .messageText:nth-of-type(8) { transform: translate(109px, 0); }"}}%%
sequenceDiagram
    actor U as Person
    participant M as Main process
    participant P as Page
    U->>M: close or quit
    M->>P: close requested, the close is held
    P->>P: wait for a running save
    opt still unsaved
        P->>U: Save, Discard or Cancel?
        alt Save
            P->>M: write the file
        else Discard
            P->>P: drop the model
        else Cancel
            Note over M,P: nothing closes
        end
    end
    opt saved or discarded
        P->>M: quit
        M->>M: release the locks and exit
    end
```

- A save that fails keeps the file open and shows the notice.
- A page that crashes or loads again lets go of the guard, so a broken page can never keep the window open.
- Close file in the menu asks the same way and closes only the file.
- Discard lets a save that is already writing finish before the lock is released.

## Menus and file drops

_Menus._ Windows and Linux have no menu bar; the hamburger menu in the page (H1.14) is the menu. macOS gets a native menu, kept to the minimum of H1.16 (`buildMacMenuTemplate`). The other file commands join it when files can be opened. Both send the same `MenuCommand`s to the page; native ones arrive through `HostApi.onMenuCommand` at the focused window, or the only one.

- Undo and Redo are Folio commands, not system roles, because they change the budget. Both do nothing yet; when they are built, the page decides when a focused text field takes them instead.
- The macOS daily run clicks every Folio menu item and reads the shortcuts from the built menu. Real key presses are not covered, because a page-level key event does not reach the native menu. A one-off run showed that a hosted macOS runner can press them through `osascript`, so a test is possible.

_The open dialog_ returns a list: one file, or several when `multiple` is set (I1.1). Every file is granted ([09_06_backups_and_locking.md](09_06_backups_and_locking.md)), and none means the person cancelled.

_Dropped files._ The sandboxed page cannot read a dropped file's path, so the preload and the main process do it:

```mermaid
%%{init: {"themeCSS": ".messageText:nth-of-type(2) { transform: translate(-110px, 0); } .messageText:nth-of-type(4) { transform: translate(109px, 0); } .messageText:nth-of-type(5) { transform: translate(109px, 0); } .messageText:nth-of-type(6) { transform: translate(112px, 0); }"}}%%
sequenceDiagram
    actor U as Person
    participant L as Preload
    participant M as Main process
    participant P as Page
    U->>L: drop files on the window
    L->>L: ignore a drop a script made
    L->>M: the real paths
    M->>M: keep absolute .csv paths,<br/>refuse more than 50
    M->>M: grant them, log the counts
    M->>P: onFilesDropped(references)
```

_Limit._ The preload cancels the browser's default for any drag that carries files, because the window would otherwise navigate to the file. A drop zone in the page still sees the event but gets no path, so a page feature that accepts files must use `onFilesDropped`, not the DOM `File` objects. The page's own drag events serve only to show that files are over the window. Drags inside the page carry no files and are unaffected.
