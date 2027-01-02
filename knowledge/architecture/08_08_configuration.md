---
section: '08.08'
title: 'Configuration'
lifecycle: published
tags: [crosscutting, settings]
key_files:
  - packages/core/src/settings/machine-settings.ts
  - apps/desktop/src/main/dev-env.ts
---

> Where each setting lives.

| Setting                                              | Kept in               | Detail                                                                                                                                                                                         |
| ---------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The budget's own (name, modules, module preferences) | The budget file       | [08.01 Domain model](08_01_domain_model.md), [08.03 Module rules](08_03_module_rules.md)                                                                                                       |
| Theme and save timing                                | The computer          | [AD-11: Settings split between file and machine](09_05_budget_file.md#ad-11-settings-split-between-file-and-machine)                                                                           |
| Log level, unredacted log and test automation        | Environment variables | [.env.example](../../.env.example), [08.05 Errors and logging](08_05_errors_logging.md), [08.07 Driving the app](08_07_testing.md#driving-the-app). A `.env` file is read only when unpackaged |
