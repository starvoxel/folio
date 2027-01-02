---
section: '08.08'
title: 'Configuration'
lifecycle: published
tags: [crosscutting, settings]
key_files:
  - packages/core/src/settings/machine-settings.ts
  - packages/core/src/modules/household/household-preferences.ts
  - apps/desktop/src/main/dev-env.ts
---

> Where each setting lives.

## The budget file and the computer

Why they are split: [AD-11: Settings split between file and machine](09_05_budget_file.md#ad-11-settings-split-between-file-and-machine).

|         | In the budget file (household)                                                                                          | On the machine (person)                             |
| ------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Built   | Modules switched on, provider profiles, transfer matching window, suspicious-check thresholds, pending transaction days | Theme, autosave interval, minimum gap between saves |
| Planned | Rolling average length, coverage tolerance, review thresholds                                                           | Auto-open last file, recent files, backup settings  |

- Which modules are on is in the shared settings. Each module's household-level settings are in its own part; Household's is `preferences`. Each is changed by a command, so it can be undone and audited.
- Machine settings are per person and not per module, except where a module adds one.
- A machine setting that cannot be read falls back to its default.

## Environment variables

The log level, the unredacted log and test automation are set by environment variables ([.env.example](../../.env.example), [08.05 Errors and logging](08_05_errors_logging.md), [08.07 Driving the app](08_07_testing.md#driving-the-app)). A `.env` file is read only when unpackaged.
