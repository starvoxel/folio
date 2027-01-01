# Plan: Audit log

| Field       | Value      |
| ----------- | ---------- |
| Status      | Draft      |
| Approved by | Pending    |
| Created     | 2026-12-31 |

## Goal

Every change to a budget file leaves an entry in its audit log ([AD-10](../knowledge/architecture/09_11_logging_and_audit.md#ad-10-an-audit-log-not-event-sourcing)). Entries can be built today (`auditEntryFor`), but nothing writes them, and what is done before writing starts leaves no history.

## Scope

- In: one write point for commands and undo; the typed `audit` part; entries for creating a budget, opening a backup and a format upgrade; the machine id; the detail missing from today's entries; the findings [#118](https://github.com/starvoxel/folio/issues/118) and [#203](https://github.com/starvoxel/folio/issues/203).
- Out: a screen that shows the log; month history (the [month-end plan](month-end-review-and-locking.md)); retention (the log is kept whole); refused commands and saves, which go to diagnostic logging only.

## What the log covers

| Change                                                                                    | Covered by                          |
| ----------------------------------------------------------------------------------------- | ----------------------------------- |
| Accounts, starting balances, observations, modules, setup steps                           | Milestone 1                         |
| Categories, rules, lines, notes, transfers, imports, pending rows, fraud and suspicious   | Milestone 1                         |
| Transfer window, pending days, thresholds, bank profiles                                  | Milestone 1; detail in milestone 2  |
| Creating a budget, copying from another file, format upgrades, opening a backup           | Milestone 3                         |
| Commands other plans add (close, reopen, re-confirm, month note, net worth, review queue) | The write point, with no extra work |
| Records dropped from a damaged file                                                       | Milestone 3                         |
| Undo and redo ([app shell](app-shell-and-settings.md) milestone 1)                        | The write point                     |
| Machine settings (theme, autosave, backup settings)                                       | Not logged: not in the file (AD-11) |

## Approach

1. _One write point in the core._ `applyCommand` appends the entry to the model in the same step that applies the change set, and undo and redo use the same function. A command cannot change the model without an entry, and a change set with no parts writes none.
2. _Undo never removes entries._ The log is not a change part, so inverting a change set cannot touch it.
3. _Every kind of change keeps its own audit rule_, which the types already require of a new kind.
4. _What an entry gains:_ the command's module (#118), the machine id, both lines and both months of a pair (#203), old and new values of settings numbers, and ids of switched modules, setup steps and changed bank profiles. An observation also records its account or entry id and date, since a removed one cannot be looked up. Never a name, note, reason, description, path or raw row.
5. _Machine id:_ a random id made once per install and kept in the machine settings. No computer or user name.
6. _File events_ are entries of their own kind. Opening a backup records the backup's date; dropping damaged records records the part and how many, never their content; an upgrade records the module and versions; creation records whether another file was copied, not which. These entries, upgrades included, are saved with the next save and do not mark the file unsaved, so autosave cannot overwrite an original just by opening its backup. When the [app shell plan](app-shell-and-settings.md) milestone 5 adds restoring to a new file, that first write holds the entry.
7. _One audit part per year_ of the entry's time, since a part over 64 MB cannot be opened; a year that would pass the limit continues in a further part.
8. _Nothing in the log is lost._ A line this app cannot read is written back as it was, and command and entity kinds it does not know are accepted.

Affected arc42 sections: 09.02, 09.04, 09.05, 09.11, 11 (R15).

## Milestones

Depends on: nothing unbuilt.

### 1. Every command writes an entry

- Does: the typed yearly `audit` parts and their schema, the keeping of unreadable lines, the write point, the module name on entries, and both months and line ids for pairs.
- Acceptance criteria: a test runs every registered command kind and finds one entry for each, and fails when a new kind has no case; entries survive save and reopen byte for byte; a refused command writes none; a 30,000-row import saves within the existing save time budget; entries past a year or past the part limit land in a further part and reopen; an unreadable audit line survives save and reopen unchanged; a save that would pass the whole-file or part-count limit fails with a message instead of writing a file that cannot be opened.
- Verified by: unit and property tests, an integration test on a real temporary file.

### 2. Detail and machine id

- Does: the settings values and ids of point 4, and the machine id (point 5).
- Acceptance criteria: each settings command's entry shows what changed; the id is stable across launches and differs between two installs; no entry from the fixtures holds a name, note, description or path.
- Verified by: unit tests, including one that searches every entry for the fixtures' text.

### 3. File events

- Does: the entries for creating a budget, opening a backup, upgrading a format and dropping damaged records.
- Acceptance criteria: each writes one entry; opening a backup leaves the file not unsaved, and the entry is in the next save; a dropped record is counted in one entry; the upgrade entry is proven with a test migration, since no real one exists.
- Verified by: unit and integration tests.

### 4. Records

- Does: AD-10, the shared kinds catalogue in 09.04, R15 and arc42 `key_files`; close #118 and #203.
- Acceptance criteria: all checks and test kinds pass.
- Verified by: CI.

## Requirements

- Security: the `audit` parts are validated on read, and an unreadable line is kept but never interpreted.
- Privacy: entries follow point 4, and no entry content reaches a diagnostic log.
- Logging: a damaged audit line is logged by count only.

## Decisions

- Month history is the history in the `months` part, not a filtered view of the log, which never holds typed text. AD-10 is corrected (Jeremy, 2026-12-31).
- One audit part per year, and a dropped record gets an entry (Jeremy, 2026-12-31).
