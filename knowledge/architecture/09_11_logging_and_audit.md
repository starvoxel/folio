---
section: '09.11'
title: 'The audit log and diagnostic logging'
lifecycle: draft
tags: [decisions, logging]
key_files:
  - apps/desktop/src/main/logger.ts
  - packages/core/src/support/folio-error.ts
  - apps/desktop/src/main/log-stack.ts
  - apps/desktop/src/main/log-message-mask.ts
  - apps/desktop/src/main/log-vocabulary.ts
  - apps/desktop/src/main/log-file.ts
  - apps/desktop/src/main/error-handlers.ts
---

> Decisions AD-10. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-10. An audit log, not event sourcing

_Context._ Event sourcing stores every change as a permanent event and rebuilds state by replaying them. It costs permanent event-format compatibility, a file that only grows, replay code whose fixes can change rebuilt history (which threatens locked months), and much harder reasoning.

_Decision._ Store current state. Keep a permanent, append-only audit log in the file, written from each command's change set: when, which computer, the command and a summary, the months and entities touched, and before/after values for money-relevant fields (amount, category, treatment, balance). It is never replayed. Month history (M1.13) is a filtered view of it. Undo change sets stay in memory only.

_Open, settled at implementation:_ retention or compaction rules; exactly which fields are recorded. The audit log never feeds diagnostic logging, which must stay free of financial data.

_Diagnostic logging._ The main process writes one JSON line per message to standard error and to `logs/folio.log` in the app's user-data folder in packaged builds (`logs-dev` in unpackaged runs; 1 MB, two rotated copies), which is never uploaded. Logged errors carry their class name, a system code such as `ENOENT` and their stack frames, never the message, because a message can quote data. Paths in frames keep their folders only below the app folder; every other path is cut to its file name, which removes the user's home folder and any folder a person named. The message of an error the app raises itself (`FolioError`, in `packages/core`) is written as it is, so it follows a message standard: fixed text plus ids, counts, dates, positions (row, column, offset) and hashes, never a value taken from a file, a field or a setting. Code that catches a third-party error wraps it in a `FolioError` and keeps the original as the cause. The message of any other error is masked before it is written, as `maskedMessage`: quoted text and any word outside a short reviewed list of error words become `<?>`, and a number survives only after a word such as `position` or `line`, so what the message can reveal is limited to that list. A log field marked `privateField` is written as `[private]`. Thrown values that are not errors are logged by type only. Uncaught exceptions and unhandled rejections are logged the same way, shown once in a fixed-text error box, and the app keeps running. Every log line carries an `id` made of a per-launch session id and a counter (such as `k7q2m9-0042`). A development-only switch (`FOLIO_LOG_UNREDACTED=1`, ignored in packaged builds) writes a second line with the same `id` for a message that has an error or a private field, holding only the raw message, raw stack, hidden words and private values. An unpackaged run shows it in the terminal and writes it to its own rotating file, `logs-dev/folio-unredacted.log`, on the developer's machine; the normal lines stay scrubbed and masked everywhere.

_Raw details, saved on purpose (approved, not yet built: logging milestone 7)._ The one exception to "no personal data in the clear" is a consented save. The raw message, raw stack and `privateField` values of logged errors are kept in an in-memory ring buffer (at most 200 entries or 1 MB, truncated strings, never an `Error` object, repeats collapsed to a count) that the app never writes to disk. The line `id` is written the same way in buffer entries, the saved file and the error boxes, so a log entry and a buffer entry are easy to connect. The buffer reaches a file only through a "Save diagnostic details…" command, where the person picks the location and the dialog says the file contains budget details; the error boxes offer it too, including before `app.exit` on a startup failure. The crash reporter stays off (AD-18); an operating-system crash dump of the app would contain the buffer, which the app cannot prevent. Details and limits are in [plans/logging.md](../../plans/logging.md).
