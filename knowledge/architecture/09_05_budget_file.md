---
section: '09.05'
title: 'The budget file'
lifecycle: published
tags: [decisions, file]
key_files:
  - packages/core/src/file/codec.ts
  - packages/core/src/settings/machine-settings.ts
  - packages/core/src/modules/household/household-preferences.ts
---

> Decisions AD-2, AD-11. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md). The modules the file holds are in [09_04_modules.md](09_04_modules.md).

## AD-2. The budget file is a zip of JSON and JSONL parts

_Context._ With AD-1, a database's strengths (querying while working, incremental writes, many writers) go unused. What matters is atomic saves, corruption detection, schema evolution, later encryption and attachments, and a format the household can inspect.

_Decision._ A budget file uses the `.folio` extension and is a zip container, like `.docx`. Small structured parts are JSON. Long lists of independent records are JSONL, one record per line: it can be streamed and gives readable diffs, and a damaged line loses one record, not the whole part.

The files inside and how one is opened are in [05.03 Budget file codec](05_03_budget_file.md).

_Saving._ A save writes a complete new file (AD-12). The same model gives the same bytes on every machine: entries go in registry order, JSON keys are sorted, and every zip timestamp is overwritten with 1980-01-01, because fflate writes local time.

_Rejected._ An in-memory database, because it would be a second copy of the data to keep in sync with every command, undo and redo. Filtering is array methods over the model.

_Consequences._ There is no native dependency. We write migration code by hand, and the file cannot be queried ad hoc outside the app.

## AD-11. Settings split between file and machine

_Decision._ What belongs to the household is in the budget file; what belongs to the person is on the machine.

|         | In the budget file (household)                                                                                          | On the machine (person)                             |
| ------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Built   | Modules switched on, provider profiles, transfer matching window, suspicious-check thresholds, pending transaction days | Theme, autosave interval, minimum gap between saves |
| Planned | Rolling average length, coverage tolerance, review thresholds                                                           | Auto-open last file, recent files, backup settings  |

- Which modules are on is in the shared settings. Each module's household-level settings are in its own part; Household's is `preferences`. Each is changed by a command, so it can be undone and audited.
- Deleting a provider profile deletes its rules, clears it from the accounts that name it and leaves their transactions alone.
- Machine settings are per person and not per module, except where a module adds one.
