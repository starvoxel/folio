---
section: '08.08'
title: 'Persistence and configuration'
lifecycle: published
tags: [crosscutting, file, settings]
key_files:
  - packages/core/src/file/migrations.ts
  - packages/core/src/settings/machine-settings.ts
  - apps/desktop/src/main/dev-env.ts
---

> How data is kept, and where each setting lives.

## Persistence

```mermaid
flowchart LR
  file[("Budget file")] -->|"open: check, migrate"| model["The whole model,<br/>in memory"]
  model -->|"commands"| model
  model -->|"save: the whole file"| file
```

- There is no database: nothing queries the file or writes part of it ([AD-1](09_05_budget_file.md)).
- The format, its checks and its version migrations are in [05.03 Budget file codec](05_03_budget_file.md); saving, locking and backups in [06.02 Open, save and close](06_02_open_save_close.md).

## Configuration

| Setting                                              | Kept in               | Detail                                                                                                                                       |
| ---------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The budget's own (name, modules, module preferences) | The budget file       | [08.01 Domain model](08_01_domain_model.md), [08.03 Module rules](08_03_module_rules.md)                                                     |
| Theme and save timing                                | The computer          | [AD-11: Settings split between file and machine](09_05_budget_file.md#ad-11-settings-split-between-file-and-machine)                         |
| Log level, unredacted log and test automation        | Environment variables | [08.05 Errors and logging](08_05_errors_logging.md), [05.04 Desktop host](05_04_desktop_host.md). A `.env` file is read only when unpackaged |
