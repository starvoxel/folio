---
section: '07'
title: 'Deployment View'
lifecycle: published
tags: [deployment, packaging, ci]
key_files:
  - apps/desktop/scripts/package.mjs
  - apps/desktop/src/main/desktop-file-host.ts
  - apps/desktop/src/main/settings-store.ts
  - apps/desktop/src/main/log-file.ts
  - apps/desktop/src/main/log-destinations.ts
  - .github/workflows/ci.yml
  - .github/workflows/macos-daily.yml
  - .github/workflows/codeql.yml
  - .github/workflows/privacy-capture.yml
---

> Where Folio runs: the packaged app, what it writes on a household's computer, and the machines that check it.

## The packaged app

```mermaid
flowchart LR
  build["Built app"] --> folder["One app folder<br/>@electron/packager,<br/>fuses set"]
  folder --> tests["End-to-end tests<br/>and privacy capture"]
  folder -.-> win["Windows installer"]
  folder -.-> mac["macOS disk image"]
```

- The tests drive the same app folder that the installers will wrap. The installer tool is chosen with the install work ([Electron foundations](../../plans/electron-foundations.md), milestone 6).

## Files on a household's computer

| File                                         | Where                                                  | Written                                   |
| -------------------------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| `<name>.folio`                               | Wherever the person chose, possibly a synced folder    | On each save                              |
| `<name>.folio.lock`                          | Beside the budget file                                 | While it is open                          |
| `.<name>.<id>.tmp`                           | Beside the budget file and in its backup folder        | Briefly; a crash can leave one            |
| `<name>.folio.lock.<id>.stale`               | Beside the budget file                                 | Briefly, while a stale lock is taken over |
| Backups                                      | `backups/` in the app-data folder, one folder per file | When a file is created or opened          |
| `settings.json`, through `settings.json.tmp` | The app-data folder                                    | When a machine setting changes            |
| `folio.log` and older copies                 | `logs/` in the app-data folder                         | While the app runs                        |
| `logs-dev/folio.log`, `folio-unredacted.log` | The app-data folder, unpackaged runs only              | Development                               |

The app-data folder is Electron's `userData`. What Electron itself keeps there is not listed.

## Machines that check it

| Workflow                                                           | Runs on                             | Does                                                  |
| ------------------------------------------------------------------ | ----------------------------------- | ----------------------------------------------------- |
| `ci.yml`, on a pull request                                        | Windows (change detection on Linux) | Static checks, unit, integration and end-to-end tests |
| `macos-daily.yml`, daily                                           | macOS                               | The full run                                          |
| `codeql.yml`, on a pull request, a push to `main` and weekly       | Linux                               | CodeQL analysis                                       |
| `privacy-capture.yml`, when a change could alter network behaviour | Linux, Windows and macOS            | The network capture (AD-18)                           |
