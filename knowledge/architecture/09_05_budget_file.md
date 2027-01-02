---
section: '09.05'
title: 'The budget file'
lifecycle: published
tags: [decisions, file]
key_files:
  - packages/core/src/file/codec.ts
---

> Decisions AD-2, AD-11. The list of all decisions is in [section 9, Architecture Decisions](09_architecture_decisions.md). The modules the file holds are in [08.03 Module rules](08_03_module_rules.md).

## AD-2. The budget file is a zip of JSON and JSONL parts

_Context._ With AD-1, a database's strengths (querying while working, incremental writes, many writers) go unused. What matters is atomic saves, corruption detection, schema evolution, later encryption and attachments, and a format the household can inspect.

_Decision._ A budget file uses the `.folio` extension and is a zip container, like `.docx`. Small structured parts are JSON. Long lists of independent records are JSONL, one record per line: it can be streamed and gives readable diffs, and a damaged line loses one record, not the whole part.

The files inside and how one is opened are in [05.03 Budget file codec](05_03_budget_file.md).

_Rejected._ An in-memory database, because it would be a second copy of the data to keep in sync with every command, undo and redo. Filtering is array methods over the model.

_Consequences._ There is no native dependency. We write migration code by hand, and the file cannot be queried ad hoc outside the app.

## AD-11. Settings split between file and machine

_Decision._ What belongs to the household is in the budget file; what belongs to the person is on the machine.

Which setting is where is in [08.08 Configuration](08_08_configuration.md).
