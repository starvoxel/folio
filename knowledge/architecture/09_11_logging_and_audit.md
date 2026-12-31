---
section: '09.11'
title: 'The audit log and diagnostic logging'
lifecycle: published
tags: [decisions, logging]
key_files:
  - apps/desktop/src/main/logger.ts
  - packages/core/src/support/folio-error.ts
  - apps/desktop/src/main/log-stack.ts
  - apps/desktop/src/main/log-message-mask.ts
  - apps/desktop/src/main/log-vocabulary.ts
  - apps/desktop/src/main/log-file.ts
  - apps/desktop/src/main/error-handlers.ts
  - packages/core/src/commands/audit.ts
  - packages/core/src/commands/audited-entity.ts
---

> Decisions AD-10. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-10. An audit log, not event sourcing

_Context._ Event sourcing stores every change as a permanent event and rebuilds state by replaying them. It costs permanent compatibility with old event formats, a file that only grows, replay code whose fixes can change rebuilt history (which threatens locked months), and much harder reasoning.

_Decision._ Store current state, and keep a permanent, append-only audit log in the file. It is never replayed. Month history (M1.13) is a filtered view of it. Undo change sets stay in memory only.

```mermaid
flowchart LR
  cmd["Command"] --> set["Change set<br/>(its inverse for an undo)"]
  set --> entry["auditEntryFor"]
  handlers["Each module's rules<br/>for its own changes"] --> entry
  entry -.-> part["audit part<br/>of the budget file"]
```

_What an entry holds:_ when; the command, and whether it was an undo; the months touched; each entity by kind and id, and whether it was added, removed or changed; and a summary that counts entities by kind, month and change.

_Money-relevant fields_ are kept before and after; every other kind is recorded by kind and id only:

| Entity                       | Fields                                             |
| ---------------------------- | -------------------------------------------------- |
| Transaction                  | Amount, line categories, fraud flag, pending state |
| Observation                  | Value                                              |
| Account                      | Starting balance                                   |
| Household's account settings | Analysis flag, transfer treatment                  |
| Transfer decision            | What was decided                                   |

- An entry never holds a description, a note or a row's raw text.
- The audit log never feeds diagnostic logging, which stays free of financial data.

_Not built yet._ Nothing in the app calls `auditEntryFor`; closing a month writes the first entries ([month-end plan](../../plans/month-end-review-and-locking.md), milestone 3). Until then the file carries the part unread.

_Open._ Which computer made the change is part of the decision, but the app has no machine id, and adding one is not decided yet. Retention or compaction is settled when the log is built (R15).

## Diagnostic logging

The main process writes one JSON line per message to standard error and to `logs/folio.log` in the app's user-data folder. The file is never uploaded. A log line must never hold financial or personal data, so an error is described like this:

```mermaid
flowchart TD
  thrown["Something is thrown"] --> isErr{"An error?"}
  isErr -- no --> type["Its type only"]
  isErr -- yes --> safe["Class name, system code,<br/>scrubbed stack, and each<br/>cause the same way"]
  safe --> ours{"FolioError?"}
  ours -- yes --> message["message:<br/>as written"]
  ours -- no --> masked["maskedMessage:<br/>unknown words hidden"]
  type --> line["Log line with an id"]
  message --> line
  masked --> line
  line -->|"development only"| raw["Second line, same id,<br/>with what was hidden"]
```

- _FolioError_ (in `packages/core`) is any error the app raises itself. Its message is fixed text plus ids, counts, dates, positions (row, column, offset) and hashes, never a value from a file, a field or a setting. Code that catches a third-party error wraps it in one and keeps the original as the cause.
- _Masking._ In any other message, quoted text and every word outside a short reviewed list become `<?>`. A number survives only after a word such as `position` or `line`.
- _Stack paths_ keep their folders only below the app folder. Any other path is cut to its file name, which removes the home folder and any folder a person named.
- _Private fields._ A field marked `privateField` is written as `[private]`.
- _Uncaught exceptions and unhandled rejections_ are logged the same way and shown once, in a box with fixed text. The app keeps running.
- _Ids._ Every line carries a per-launch session id and a counter, such as `k7q2m9-0042`.
- _Files._ 1 MB, with two rotated copies. Unpackaged runs use `logs-dev`.
- _The unredacted line_ is written only for a line with an error or a private field. It holds the raw message, raw stack, hidden words and private values. It needs `FOLIO_LOG_UNREDACTED=1` and is ignored in packaged builds. It goes to the terminal and to its own rotating file, `logs-dev/folio-unredacted.log`; the normal lines stay scrubbed.
- _Planned:_ a person can save raw details from memory to a file they choose, for errors a scrubbed line cannot explain ([logging plan](../../plans/logging.md), milestone 7).
