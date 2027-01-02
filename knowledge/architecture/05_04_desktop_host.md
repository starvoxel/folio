---
section: '05.04'
title: 'Desktop host'
lifecycle: published
tags: [structure, host, security]
key_files:
  - packages/renderer/src/app/menu-commands.ts
  - packages/host-api/src/host-api.ts
  - apps/desktop/src/preload/preload.ts
  - apps/desktop/src/shared/file-ref.ts
  - apps/desktop/src/main/ipc.ts
  - apps/desktop/src/main/file-host.ts
  - apps/desktop/src/main/path-grants.ts
  - apps/desktop/src/main/dropped-files.ts
  - apps/desktop/src/preload/file-drops.ts
  - apps/desktop/src/main/menu-template.ts
---

> The Electron main process and preload: everything the page can reach outside itself.

## Overview Diagram

```mermaid
flowchart LR
  page["Page<br/>(renderer)"] -->|"window.folioHost"| preload["Preload bridge"]
  preload -->|"checked IPC"| ipc["IPC handlers"]
  ipc --> files["Files, locks,<br/>backups"]
  ipc --> other["Dialogs, menus,<br/>settings, log"]
  files --> disk[("Disk")]
```

## Motivation

The page is sandboxed and must not depend on Electron (AD-18, AD-19).

## Contained Building Blocks

| Part of `apps/desktop/src/` | Files                                                                                                                          | Holds                                                                                |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Start and window            | `main.ts`, `window.ts`, `window-size.ts`, `protocol.ts`, `app-files.ts`, `app-origin.ts`                                       | Startup order, the one window and serving the built page                             |
| Hardening                   | `hardening.ts`, `csp.ts`, `debug-guard.ts`, `dev-env.ts`                                                                       | [08.04 Security and privacy](08_04_security_privacy.md)                              |
| Bridge                      | `preload/preload.ts`, `shared/`, `ipc.ts`, `ipc-failures.ts`                                                                   | The only surface the page has; requests are shape-checked and errors lose their text |
| Files                       | `file-host.ts`, `desktop-file-host.ts`, `atomic-write.ts`, `lock-*.ts`, `backup*.ts`, `serial-queue.ts`, `retry.ts`, `*fs*.ts` | Saving, locking and backups ([06.02 Open, save and close](06_02_open_save_close.md)) |
| Access                      | `path-grants.ts`, `file-dialogs.ts`, `dropped-files.ts`, `preload/file-drops.ts`                                               | Which paths the page may name                                                        |
| Menus and close             | `menu-template.ts`, `menu-automation.ts`, `close-guard.ts`                                                                     | The macOS menu and holding a close while there is unsaved work                       |
| Settings and logs           | `settings-store.ts`, `logger.ts`, `log-*.ts`, `file-event-log.ts`, `error-handlers.ts`                                         | [08.05 Errors and logging](08_05_errors_logging.md)                                  |

## Important Interfaces

### The host interfaces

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

### Which paths the page may name

The page may name only files the person chose. This is a security boundary, enforced in the main process (`PathGrants`):

- A path is granted when a native dialog returns it, or when the person drops a CSV file ([below](#menus-and-file-drops)). Every operation refuses any other path with `permissionDenied`.
- The newest backup offered after damage (`latestBackup`) is granted for reading only, so a page cannot replace the copy it is about to be offered.
- Logs carry sizes, counts and outcomes, never names, paths or contents.
- The sandboxed preload can load only Electron, so it bundles its own checks (`shared/file-ref.ts`) and none of the core.
- The context bridge copies only an error's message, so the failure code travels as a `[code]` prefix that `hostErrorCode` reads.

### Menus and file drops

_Menus._ Windows and Linux have no menu bar; the hamburger menu in the page (H1.14) is the menu. macOS gets a native menu, kept to the minimum of H1.16 (`buildMacMenuTemplate`). The other file commands join it when files can be opened. Both send the same `MenuCommand`s to the page; native ones arrive through `HostApi.onMenuCommand` at the focused window, or the only one.

- New, Save, Close file, Settings and, once a budget is open, Import CSV work. Open, Undo, Redo and About are not built, and the page's menu shows them disabled. Save As has no entry there.
- Undo and Redo are Folio commands, not system roles, because they change the budget. When they are built, the page decides when a focused text field takes them instead.
- The macOS daily run clicks every Folio menu item and reads the shortcuts from the built menu. Real key presses are not covered, because a page-level key event does not reach the native menu. A one-off run showed that a hosted macOS runner can press them through `osascript`, so a test is possible.

_The open dialog_ returns a list: one file, or several when `multiple` is set (I1.1). Every file is granted ([above](#which-paths-the-page-may-name)), and none means the person cancelled.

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
