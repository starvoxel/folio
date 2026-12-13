---
section: '09.02'
title: 'The file, backups and the host interface'
lifecycle: draft
tags: [decisions, file, host]
key_files:
  - packages/core/src/file/codec.ts
  - packages/core/src/file/parts.ts
  - packages/core/src/file/manifest.ts
  - packages/core/src/file/part-schemas.ts
  - packages/core/src/modules/household/parts.ts
  - packages/core/src/modules/household/part-schemas.ts
  - packages/core/src/modules/networth/parts.ts
  - packages/core/src/file/modules.ts
  - packages/core/src/file/module-registry.ts
  - packages/core/src/shared/module-contract.ts
  - packages/core/src/file/carried-references.ts
  - packages/core/src/file/zip-bytes.ts
  - packages/host-api/src/host-api.ts
  - apps/desktop/src/main/file-host.ts
  - apps/desktop/src/main/atomic-write.ts
  - apps/desktop/src/main/lock-file.ts
  - apps/desktop/src/main/backups.ts
  - apps/desktop/src/main/file-event-log.ts
  - packages/renderer/src/session/file-session.ts
  - packages/renderer/src/session/budget-document.ts
  - apps/desktop/src/main/backup-store.ts
  - apps/desktop/src/main/serial-queue.ts
  - apps/desktop/src/main/menu-template.ts
  - apps/desktop/src/main/menu-automation.ts
  - apps/desktop/src/main/dropped-files.ts
  - apps/desktop/src/preload/file-drops.ts
---

> Decisions AD-2, AD-11, AD-12, AD-19. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-2. The budget file is a zip of JSON and JSONL parts

_Context._ With AD-1, a database's strengths (querying while working, incremental writes, many writers) go unused. What matters is atomic saves, corruption detection, schema evolution, later encryption and attachments, and a format the household can inspect.

_Decision._ A budget file uses the `.folio` extension and is a zip container, like `.docx`:

- `manifest.json`: file-format version, app version, a checksum per part, and whether each part is JSON or JSONL.
- One part per area (accounts, transactions, rules, months, net worth, settings, audit log). Parts that are long lists of independent records, such as transactions and the audit log, may be JSONL (one record per line). JSONL allows streaming and readable diffs, and a damaged line loses one record, not the whole part. Small structured parts stay JSON.
- `summary.json`: what the start screen shows (H1.1) without loading the rest.

Save writes a complete new file beside the original, flushes it, then atomically replaces the original. Save goes through the host (AD-19), which owns file-system access. Format upgrades are one migration step per format version on the way in. Parts are read and written with `JSON.parse` and `JSON.stringify` (JSONL line by line) and zipped with fflate. Every part is validated against a schema (for example with zod) on the way in, because parsed JSON is untrusted input.

_Version 1 (in `packages/core/src/file/`)._ The container is pure bytes in, bytes out; `encodeFolio` and `decodeFolio` do no file I/O and return typed failures, never throw on input.

- _Parts._ The shared parts are declared in `file/parts.ts`; each module declares its own in `modules/<module>/parts.ts`, with its schemas beside it (shared: `settings`, `accounts`, `observations` (JSONL), `months`, `audit`; household: `account-settings` (its settings for each account, keyed by account id), `categories`, `transactions`, `rules`; net worth: `networth`), composed on demand by `partsOf` into one list that encode, decode and the manifest walk. A part's file is `<module>/<part>.json` or `.jsonl`; the derived `summary.json` and `manifest.json` stay at the root. A part whose plan has not landed is _carried_: validated as any list or object, kept unread and written back as it was, so a file saved by this version loses nothing a later one wrote.
- _Modules (foundation milestone 1)._ The manifest has a `modules` map (name to version) for the optional modules (`household`, `networth`; the shared core is the container's own `formatVersion` and may not be listed), and every part names its module. A module this app does not know, or that is newer than the registry says, is _carried_: its parts are checksummed, held to the size limits, parsed as JSON and returned as the exact bytes (`carriedModules`), and `encodeFolio` writes them back unchanged with the module's own version. Its registered parts are neither looked for nor read, so a carried household leaves categories empty. Each module has its own migration chain and sees only its own parts (`migrationFailed` names the module). Module and part names are matched against a pattern, and a carried file must sit in `<module>/` with a name that starts alphanumeric, before either becomes a path in the zip; a file lists at most 16 modules once the registered modules are counted, which is also what the log accepts; a registered part must keep its module and file, and a carried part may not take the summary's or another module's part name. Deleting an account is refused while any carried module's data mentions its id (`modulesMentioning` scans the bytes, since this app cannot tell a reference from a coincidence), with the module names in the failure; archiving stays allowed, and each refusal is logged at Info with the id and module. The file session logs the modules and versions at Info and each carried module's name at Warn, from a closed event whose names are pattern-checked at the IPC boundary.
- _Module registry and switching (foundation milestone 5)._ A `ModuleDefinition` is the one place a module says what it is: name and version, migration chain, part declarations, `references` (which part holds ids of which shared kind, so `modulesReferencing` can refuse deleting a record a module cites, alongside the carried-bytes scan), an optional `CloseParticipant` (checklist items and `freeze(month)`, which `closeItemsFor` collects from enabled modules only), published functions (`publishedFunction` returns nothing while the module is off, so a consumer falls back to manual entry) and an optional `onEnable`. `createModuleRegistry` composes definitions and refuses a malformed or clashing one; the codec and the commands take the registry, and the shipped one is `SHIPPED_REGISTRY`. A module's parts are written when it is enabled or holds any content and are read only when the manifest lists it, so a file with only net worth has no household part and opens; a file whose settings enable a module it lacks is refused. Parts of a registered module the model has no typed field for live in `moduleParts`. `enabledModules` in the shared settings is changed by `enableModule` (adds the module's empty parts and what `onEnable` needs, such as the Income category) and `disableModule` (data stays). A test-only fixture module shows a new module needs no change to the shared core. Dependency rules keep the shared core from importing a module and a module from importing another's files except its `published.ts`.
- _Checksums._ SHA-256 per part, in the manifest, through an injected `Digest`. `core` has no `crypto` typings and must stay free of Node and the DOM, so the host passes `crypto.subtle` and tests pass the same call. A mismatch refuses the whole file (`checksumMismatch`, naming the part), which is the corruption check and the trigger for the backup offer (H1.11).
- _Damaged lines._ In a file whose checksums match, a JSONL line that does not parse or fit its schema is dropped and reported by line number; the rest opens.
- _Determinism._ Entries are written in registry order, JSON keys are sorted, and every zip timestamp is overwritten with 1980-01-01, because fflate writes local time. The same model gives the same bytes on every machine.
- _Failures._ `notAZip` (also for a zip that claims more than 64 MiB for an entry, 256 MiB in all, or more than 64 entries, checked before anything is inflated), `manifestMissing`, `manifestInvalid`, `newerFormat`, `partMissing`, `checksumMismatch`, `schemaInvalid` (part and path, no value) and `migrationFailed` (module and version). The migration chains are empty while version 1 is a draft.

_Amended 2026-11-29: modules._ Folio is a set of modules sharing one file, each usable alone (Household and Net worth first; Investments and Retirement later). The shared core is always on: settings, accounts and their owners, dated observations, the calendar of months with their state, and the audit log. A module adds parts and never changes the core's. The manifest gains a `modules` map with a version for each module present, parts are grouped by module (`shared/accounts.json`, `household/transactions.jsonl`), and migrations are one chain per module. A module this app does not know, or knows only in an older version, is carried: validated as generic JSON within the size limits, kept unread and written back unchanged, so an older app never loses or alters what a newer one wrote. `newerFormat` remains only for the container itself. Which modules are switched on is a file setting (AD-11). _Shared kinds._ A record kind is shared only when two or more modules need the same record's identity and it means something without any module; otherwise it stays in its module and others read it through a published interface (AD-3). Adding a kind to the catalogue below is an amendment here. A kind that starts in a module is promoted when a second module needs it, by a migration of both modules' versions. Ids are global and typed and records refer to each other by id only, so promotion moves a record's home and no reference to it.

| Kind         | Id                       | Extension rule                                                  | Reference rule                                                   |
| ------------ | ------------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------- |
| Settings     | none (one record)        | Each module keeps its own settings in its own part              | Not applicable                                                   |
| Accounts     | `Id<'Account'>`          | Per-module records keyed by the account id                      | Deleting is refused while any module refers to it; archive works |
| Owners       | `Id<'Person'>` (bare id) | None yet; a people part is an additive migration later          | No record to delete, so none                                     |
| Observations | `Id<'Observation'>`      | A module reads them by subject; it adds none of its own fields  | Removing one is refused while another module's record cites it   |
| Months       | `YearMonth`              | Each module freezes its figures in its own part, keyed by month | Never deleted                                                    |
| Audit log    | none (append-only)       | Entries name the module that made the change                    | Never deleted                                                    |

A module that is carried counts as referring to an id when its part mentions it. Deleting an account is enforced today (the carried scan, and declared references once a module declares any; none do yet); removing an observation is not yet, because nothing but tests writes one and no module cites it (foundation plan decision 12).

Filtering stays in memory: array methods over the model plus a few lookup indexes (by month, by account) that change sets keep up to date. An in-memory database was rejected because it would be a second copy of the data to keep in sync with every command, undo and redo.

_Consequences._ There is no native dependency. Encryption, when it comes, is AES-GCM over the file's bytes, and attachments (PDF import) become zip entries. We write migration code by hand, and the file cannot be queried ad hoc outside the app.

## AD-11. Settings split between file and machine

_Decision._

| Stored in the budget file (household)                                                                                                                       | Stored on the machine (person)                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Provider profiles, transfer matching window, rolling average length, coverage tolerance, review and suspicious-transaction thresholds, online-lookup opt-in | Theme, autosave interval, auto-open last file, recent files, backup location |

The online-lookup opt-in lives in the file because it decides whether household data leaves the computer.

_Amended 2026-11-29: modules._ The file also records which modules are switched on, in the shared settings; each module's household-level settings (the row above is the household module's) live in its own part. Machine settings stay per person on the machine and are not per module, except where a module adds one.

## AD-12. Backups, lock file and on-disk change check

_Decision._ Back up the file on open and on a rotating schedule, to the local app-data folder rather than beside the file, so a synced folder does not fill with copies (H1.10). A sidecar `.lock` file warns when another computer has the file open. Before saving, check whether the file changed on disk since it was loaded and warn instead of overwriting. Frequency and retention are set in the backup plan.

_Built (Electron foundations milestone 2)._ The main process implements these behind `HostApi` and `FileStore`, and the mock follows the same rules.

- _Save._ `writeAtomically` writes a temporary file beside the target, flushes it, renames it over the target, and flushes the folder where the operating system allows (not on Windows). When the caller passes the stamp it last saw (modification time in whole milliseconds and size) and the file differs, nothing is written and the result is `changedOnDisk`; a file deleted since it was read rejects with `notFound` instead of being recreated. A crash leaves the old file or the new one; a crash can leave a leftover `.name.id.tmp` file, which later saves ignore (so does a `.lock.id.stale` file left by a crash during a takeover). On Windows the rename is retried a few times when antivirus or a sync client briefly holds the target. The new file gets the default permissions, not the old file's.
- _Lock._ `<file>.lock` is created with "fail if it exists", so two apps never both take it. It holds the computer's name, the process id, a per-run id and the time. A lock is stale when its process has died on this computer, or after 24 hours when it came from another computer, which cannot be asked. A stale lock is reported, and replaced only when the renderer asks with `takeOverStale` after telling the person. A normal quit releases the app's locks. Replacing a stale lock moves it aside and checks it first, and puts back a live lock that another app created in the meantime; two apps replacing the same stale lock in the same instant can still both fail, which is accepted. A process id reused after a crash keeps a lock looking live until the next restart.
- _Backups._ Each file gets a folder under `<app data>/backups`, named by a hash of its path (resolved, and case-folded where the file system ignores case), holding copies named `name_<UTC time to the second>.ext` (such as `Household 2026_20261126-024500.folio`; a second backup in the same second becomes `…_2.ext`, then `_3`, numbered above the highest in use, and backups of one file are written one at a time); the newest 10 stay (`BACKUPS_KEPT`; the backup just written is never the one deleted, even if the clock moved backwards; until the backup settings arrive with the app shell plan). Nothing is written beside the budget file.
- _Paths._ The renderer may name only files the person chose: the native dialogs return a path and the main process remembers it (`PathGrants`); every operation refuses any other path with `permissionDenied`. The newest backup offered after damage (`latestBackup`) is granted for reading only, so a page cannot replace the copy it is about to be offered. Logs carry sizes, counts and outcomes, never names, paths or contents. The context bridge copies only an error's message, so the failure code travels as a `[code]` prefix that `hostErrorCode` reads.

_File session (Setup and accounts milestone 3)._ The renderer opens and saves through one `FileSession` (`packages/renderer/src/session/`), which wraps `FileStore`, the codec and the lock so screens never see bytes or stamps. `create` asks for a location with the save dialog, takes the lock, writes an empty budget and backs it up, so the file exists, is locked and is safe before the first edit. `open` takes the lock, reads and decodes, then backs up the bytes it read; a file that fails to decode is never backed up, so a damaged file cannot push good backups out of the rotation. The previous file is released only when the new one has opened. Every failure is a typed value with a plain message that repeats nothing from the file (`session-messages.ts`). The text is kept in that one module as fixed sentences with at most a computer name as a parameter, so it can be translated later without touching the session logic (localization is not planned yet). A damaged file offers its newest backup through `latestBackup`, which the main process grants for reading only; `openBackup` opens it bound to the damaged file, so a save replaces it. `save` passes the stamp from the last read and turns `changedOnDisk` into the warning of AD-12, never an overwrite. Decode failures and other outcomes reach the log through `HostApi.logFileEvent`: a closed list of events (a code, a count, a flag), so a log line cannot carry a name, a path or an amount whatever the page sends. Host error codes (`HOST_ERROR_CODE`), the file format's failure codes (`DECODE_FAILURE_CODE`), the file event kinds and open failure reasons (`FILE_EVENT_KIND`, `OPEN_FAILURE_REASON`) and the session's failure kinds are named constants that code, messages and tests refer to by name, and the main process keeps one map of event kind to log level, text and fields (`FILE_EVENT_LOG`), which its tests read.

_The open budget (Setup and accounts milestone 5)._ `createBudgetDocument` holds the model of the open file in a core store, changes it only through `applyCommand` and saves through the file session, so screens read one store and call `dispatch` and `save`. It is dirty after any command that succeeded, and clean again after a save only if the model did not change while the save ran. Account parts of the file carry a starting balance, or null when none was entered (AD-4).

## AD-19. The platform is one interface: HostApi and FileStore

_Context._ The renderer and the core must not depend on Electron, so a read-only web build, a mobile wrapper, a mock for tests and a server-backed store can all slot in.

_Decision._ The renderer reaches the operating system only through a `HostApi` defined in the `host-api` package: open and save dialogs, reading and writing file bytes, an atomic save, lock acquire and release with stale-lock detection, backups and the newest backup of a file, app-data settings, a closed list of file events for the log, native menu events, file-drop events, reveal in folder and quit. Electron implements it with a preload bridge and main-process handlers; the renderer sees only that interface. Budget storage sits behind a narrower `FileStore` (open, save, lock, back up, newest backup) so the data source can change without touching the screens.

- _Desktop._ The main process does the file work: write a temporary file, flush, rename over the target (AD-12). A native file drop event supplies paths for CSV import. The core runs in the renderer's main thread; file bytes pass over the bridge. A worker stays possible because the core has no DOM or Node dependency, and the performance initiative can decide it with real 10-year measurements (decided at the scaffold, 2026-11-13).
- _Web, later and read-only first._ A browser implementation reads a `.folio` file picked with a plain file input and parses it locally with no upload, so it works in every browser without the File System Access API. There is no save, no lock and no native menu there.
- _Server backend, later._ A household-hosted server is another `FileStore` implementation, opt-in and controlled by the household. It is not built and not designed in v1; the interface is the only preparation, and the data layer avoids assuming a local file where that costs nothing. When it arrives, H1.12 is reworded, the content security policy allows exactly that origin, and the AD-18 capture allowlists it.
- _Mobile, later._ A wrapper around the same renderer is possible. It is not evaluated.

_Menus and drops (Electron foundations milestone 3)._ Windows and Linux have no menu bar; the hamburger menu in the page (H1.14) is the menu. macOS gets a native menu, kept to the minimum of H1.16 for now (`buildMacMenuTemplate`: Folio with About, Settings and Quit; File with Save, for Cmd+S; Edit with Undo and Redo as Folio commands and the system cut, copy, paste and select-all roles). The other file commands (New, Open, Save As, Close file, Import CSV) join when files can be opened. Folio commands go to the focused window (the only window, when none is focused) as `MenuCommand`s and reach the page through `HostApi.onMenuCommand`, the same door the hamburger menu uses. Undo and Redo are not system roles because they change the budget; the page decides when a focused text field takes them instead. The macOS daily run clicks every Folio menu item through the automation commands and checks that each command reaches the page, and reads the shortcuts from the built menu; real key presses on the shortcuts are not in the regular run (a page-level key event does not reach the native menu). A one-off run on 2026-11-26 showed a hosted macOS runner does let `osascript` and System Events press Cmd+S, Cmd+Z, Cmd+Shift+Z and Cmd+, and that each reaches the page; the experiment was then removed, and can be recovered from the history of the pull request that added it.

Dropped files: the sandboxed page cannot read a dropped file's path, so the preload watches the window for a drop the user made (a trusted event; a script's synthetic drop is ignored), reads each file's real path with `webUtils.getPathForFile`, and tells the main process. The main process keeps only absolute paths of `.csv` files (at most 50), grants them like dialog results, logs the counts, and sends the references back to the page through `HostApi.onFilesDropped`. _Known conflict._ The preload cancels the browser's default for any drag that carries files (otherwise the window would navigate to the file), and it does not stop the event, so a drop zone in the page still sees it, but without a path. Drags inside the page carry no files, so in-page drag and drop (for example reordering) is unaffected; a page feature that wants to accept files must use `onFilesDropped`, not the DOM `File` objects.

_Consequences._ Every feature that touches the file system or the OS goes through the interface and has a mock. The Tauri slice showed a second host can be written in about a hundred lines of Rust plus a thin adapter, which is the check that the boundary holds.
