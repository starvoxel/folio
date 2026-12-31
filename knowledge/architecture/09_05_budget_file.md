---
section: '09.05'
title: 'The budget file'
lifecycle: published
tags: [decisions, file]
key_files:
  - packages/core/src/file/codec.ts
  - packages/core/src/file/parts.ts
  - packages/core/src/file/manifest.ts
  - packages/core/src/file/part-schemas.ts
  - packages/core/src/modules/household/part-schemas.ts
  - packages/core/src/file/zip-bytes.ts
---

> Decisions AD-2, AD-11. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md). The modules the file holds are in [09_04_modules.md](09_04_modules.md).

## AD-2. The budget file is a zip of JSON and JSONL parts

_Context._ With AD-1, a database's strengths (querying while working, incremental writes, many writers) go unused. What matters is atomic saves, corruption detection, schema evolution, later encryption and attachments, and a format the household can inspect.

_Decision._ A budget file uses the `.folio` extension and is a zip container, like `.docx`. Small structured parts are JSON. Long lists of independent records are JSONL, one record per line: it can be streamed and gives readable diffs, and a damaged line loses one record, not the whole part.

The zip holds these files:

| Where                   | Files                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Top level               | `manifest.json`: the versions of the container, the app and each module, and the checksum and kind of each part       |
|                         | `summary.json`: what the start screen shows                                                                           |
| `shared/`               | `settings.json`, `accounts.json`, `observations.jsonl`, `months.json`\*, `audit.jsonl`\*                              |
| `household/`            | `account-settings.json`, `preferences.json`, `categories.json`, `rules.json`, `transactions.jsonl`, `transfers.jsonl` |
| `networth/`             | `networth.json`\*                                                                                                     |
| Another module's folder | Files of a module this app does not know, kept as exact bytes                                                         |

\* This version does not use the file yet. It checks only that it holds a list (or, in a `.jsonl` file, one object per line) and writes the contents back on save, so nothing a later version stored is lost.

Each module declares its own files and schemas. Which modules a budget holds, and how an unknown one is kept, are in [09_04_modules.md](09_04_modules.md).

_Opening._ Parsed JSON is untrusted input, so every part is checked against a schema on the way in. `encodeFolio` and `decodeFolio` are bytes in, bytes out, with no file I/O. Decoding returns a typed failure instead of throwing, and a failure names a part, a path or a version, never a value:

```mermaid
flowchart TD
    A[Bytes] --> B{Zip within<br/>the limits?}
    B -- yes --> C{Manifest there,<br/>and JSON?}
    C -- yes --> D{Container version<br/>known?}
    D -- yes --> V{Rest of the<br/>manifest valid?}
    V -- yes --> E{Every part there,<br/>checksum right?}
    E -- yes --> F{Older versions<br/>migrated?}
    F -- yes --> G{Parts fit their schemas<br/>and the model checks?}
    G -- yes --> H[Opened, with the damaged<br/>JSONL lines listed]
    B -- notAZip --> X[Refused]
    C -- manifestMissing,<br/>manifestInvalid --> X
    D -- newerFormat --> X
    V -- manifestInvalid --> X
    E -- manifestInvalid,<br/>partMissing,<br/>checksumMismatch --> X
    F -- migrationFailed --> X
    G -- schemaInvalid --> X
```

- _Limits._ A zip that claims more than 64 MiB for an entry, 256 MiB in all, or more than 64 entries is `notAZip`, checked before anything is inflated.
- _Newer container._ Its version is read before the rest of the manifest is checked, so a newer file is reported as newer, not as damaged.
- _Checksums._ SHA-256 per part, in the manifest. A mismatch refuses the whole file, which is the corruption check and the trigger for the backup offer (H1.11). `core` stays free of Node and the DOM, so the host passes in the digest (`crypto.subtle`).
- _Damaged lines._ In a file whose checksums match, a JSONL line that does not parse or fit its schema is dropped and reported by part and line number; the rest opens. A transaction whose lines do not sum to its amount is dropped this way.
- _Model checks._ What a schema cannot say refuses the file. Household checks for repeated ids, a missing Income category, records of an account that is not there, and a line in two transfers.
- _Text that is not JSON_ fails before the migrations, also as `schemaInvalid`.
- _Migrations._ One step per version on the way in, a chain for the container and one for each module. The chains are empty while version 1 is a draft.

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
