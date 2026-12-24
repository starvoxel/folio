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

_Decision._ A budget file uses the `.folio` extension and is a zip container, like `.docx`:

- `manifest.json`: file-format version, app version, a checksum per part, and whether each part is JSON or JSONL.
- One part per area (accounts, transactions, rules, months, net worth, settings, audit log). Parts that are long lists of independent records, such as transactions and the audit log, may be JSONL (one record per line). JSONL allows streaming and readable diffs, and a damaged line loses one record, not the whole part. Small structured parts stay JSON.
- `summary.json`: what the start screen shows (H1.1) without loading the rest.

Save writes a complete new file beside the original, flushes it, then atomically replaces the original. Save goes through the host (AD-19), which owns file-system access. Format upgrades are one migration step per format version on the way in. Parts are read and written with `JSON.parse` and `JSON.stringify` (JSONL line by line) and zipped with fflate. Every part is validated against a schema (for example with zod) on the way in, because parsed JSON is untrusted input.

_Version 1 (in `packages/core/src/file/`)._ The container is pure bytes in, bytes out; `encodeFolio` and `decodeFolio` do no file I/O and return typed failures, never throw on input.

- _Parts._ The shared parts are declared in `file/parts.ts`; each module declares its own in `modules/<module>/parts.ts`, with its schemas beside it (shared: `settings`, `accounts`, `observations` (JSONL), `months`, `audit`; household: `account-settings` (its settings for each account, keyed by account id), `preferences` (its household-level settings, AD-11), `categories`, `transactions`, `transfers` (JSONL, what was decided about transfers), `rules`; net worth: `networth`), registered with the module host and composed on demand by `partsOf` into one list that encode, decode and the manifest walk. A part's file is `<module>/<part>.json` or `.jsonl`; the derived `summary.json` and `manifest.json` stay at the root. Which modules exist and how an unknown one is kept are in [09_04_modules.md](09_04_modules.md). A part whose plan has not landed is _carried_: validated as any list or object, kept unread and written back as it was, so a file saved by this version loses nothing a later one wrote. The household `transactions` part names the model field it is read into (`field` in its declaration), the typed `transactions`: each line is a `Transaction` (AD-6) checked by `transactionLineSchema`, which also drops a line whose lines do not sum to its amount, and the module's model check refuses a repeated id, a transaction whose account is missing or a line in two transfers. The household `rules` part is read into the typed `rules` field and checked by `rulesPartSchema` (AD-9); a repeated id is refused.
- _Checksums._ SHA-256 per part, in the manifest, through an injected `Digest`. `core` has no `crypto` typings and must stay free of Node and the DOM, so the host passes `crypto.subtle` and tests pass the same call. A mismatch refuses the whole file (`checksumMismatch`, naming the part), which is the corruption check and the trigger for the backup offer (H1.11).
- _Damaged lines._ In a file whose checksums match, a JSONL line that does not parse or fit its schema is dropped and reported by line number; the rest opens.
- _Determinism._ Entries are written in registry order, JSON keys are sorted, and every zip timestamp is overwritten with 1980-01-01, because fflate writes local time. The same model gives the same bytes on every machine.
- _Failures._ `notAZip` (also for a zip that claims more than 64 MiB for an entry, 256 MiB in all, or more than 64 entries, checked before anything is inflated), `manifestMissing`, `manifestInvalid`, `newerFormat`, `partMissing`, `checksumMismatch`, `schemaInvalid` (part and path, no value) and `migrationFailed` (module and version). The migration chains are empty while version 1 is a draft.

Filtering stays in memory: array methods over the model plus a few lookup indexes (by month, by account) that change sets keep up to date. An in-memory database was rejected because it would be a second copy of the data to keep in sync with every command, undo and redo.

_Consequences._ There is no native dependency. Encryption, when it comes, is AES-GCM over the file's bytes, and attachments (PDF import) become zip entries. We write migration code by hand, and the file cannot be queried ad hoc outside the app.

## AD-11. Settings split between file and machine

_Decision._

| Stored in the budget file (household)                                                                                                                       | Stored on the machine (person)                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Provider profiles, transfer matching window, rolling average length, coverage tolerance, review and suspicious-transaction thresholds, online-lookup opt-in | Theme, autosave interval, auto-open last file, recent files, backup location |

The online-lookup opt-in lives in the file because it decides whether household data leaves the computer.

_Modules._ The file also records which modules are switched on, in the shared settings; each module's household-level settings (the row above is the household module's) live in its own part: for the household module that is `preferences`, read into the model's `householdPreferences`. It holds the transfer matching window, the suspicious-check thresholds and the household's own provider profiles so far, each changed by a command so it undoes and is audited (`preference-commands.ts`); the other settings join it when they are built. Deleting a profile clears it from the accounts that name it and leaves their transactions alone. Machine settings stay per person on the machine and are not per module, except where a module adds one.
