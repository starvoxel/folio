---
section: '05.03'
title: 'Budget file codec'
lifecycle: published
tags: [structure, file]
key_files:
  - packages/core/src/file/codec.ts
  - packages/core/src/file/parts.ts
  - packages/core/src/file/manifest.ts
  - packages/core/src/file/part-schemas.ts
  - packages/core/src/modules/household/part-schemas.ts
  - packages/core/src/file/zip-bytes.ts
  - packages/core/src/modules/household/model-check.ts
---

> What is inside a `.folio` file and how one is opened. Why it is a zip of JSON is [AD-2: The budget file is a zip of JSON and JSONL parts](09_05_budget_file.md#ad-2-the-budget-file-is-a-zip-of-json-and-jsonl-parts).

## Contents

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

Each module declares its own files and schemas. Which modules a budget holds, and how an unknown one is kept, are in [08.03 Module rules](08_03_module_rules.md).

_Saving._ A save writes a complete new file ([06.02 Open, save and close](06_02_open_save_close.md#writing-the-file)). The same model gives the same bytes on every machine: entries go in registry order, JSON keys are sorted, and every zip timestamp is overwritten with 1980-01-01, because fflate writes local time.

## Opening

Parsed JSON is untrusted input, so every part is checked against a schema on the way in. `encodeFolio` and `decodeFolio` are bytes in, bytes out, with no file I/O. Decoding returns a typed failure instead of throwing, and a failure names a part, a path or a version, never a value:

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
