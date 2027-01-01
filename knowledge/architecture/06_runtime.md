---
section: '06'
title: 'Runtime View'
lifecycle: published
tags: [runtime]
key_files:
  - apps/desktop/src/main/main.ts
  - packages/renderer/src/app/mount-app.tsx
---

> What happens, in order, in the scenarios that shape the design.

| Scenario                                                                      | Covers                                                      |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [06.01 Startup](06_01_startup.md)                                             | The main process, the page and module registration          |
| [06.02 Open, save and close](06_02_open_save_close.md)                        | A budget file from creation to quit, with locks and backups |
| [06.03 Import a statement and match transfers](06_03_import_and_transfers.md) | The import dialog, confirming and deciding a pair           |

The path of one command is drawn in [AD-4: Every change is a command, checked by one lock guard](09_02_commands_and_undo.md#ad-4-every-change-is-a-command-checked-by-one-lock-guard).
