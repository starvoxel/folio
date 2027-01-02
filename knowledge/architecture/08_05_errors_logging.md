---
section: '08.05'
title: 'Errors and logging'
lifecycle: published
tags: [crosscutting, logging]
key_files:
  - apps/desktop/src/main/logger.ts
  - apps/desktop/src/main/log-stack.ts
  - apps/desktop/src/main/log-message-mask.ts
  - apps/desktop/src/main/log-vocabulary.ts
  - apps/desktop/src/main/log-file.ts
  - apps/desktop/src/main/error-handlers.ts
  - apps/desktop/src/main/file-event-log.ts
  - packages/core/src/support/folio-error.ts
---

> How failures reach the person, and the log, without carrying financial or personal data.

## Failures the person sees

- The core and the file session return failures as typed values, not exceptions; the screens turn them into fixed sentences that repeat nothing from a file ([06.02 Open, save and close](06_02_open_save_close.md#creating-and-opening)).
- A failure that crosses the bridge carries fixed text and one of `notFound`, `permissionDenied`, `unavailable` or `invalid`, so no data from the main process reaches the page.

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

## The file event log

Outcomes reach the log only as `FileEvent`s, a closed list of codes, counts and flags, so a log line cannot carry a name, a path or an amount whatever the page sends. The main process maps each kind to a level and text (`FILE_EVENT_LOG`).

| Event                                                                                                                       | Level |
| --------------------------------------------------------------------------------------------------------------------------- | ----- |
| Created, opened, saved (with what started the save)                                                                         | Info  |
| Open failed, save refused (with the trigger and reason), module carried                                                     | Warn  |
| Delete of an account or observation refused by a module's reference, a transfer decision refused                            | Info  |
| Command refused because its module is off or carried: the module and the command's kind                                     | Info  |
| Pending rows imported (how many added, replaced, cleared and left out), a pending transaction removed or kept, that refused | Info  |
| Search for transfers: how many and how long                                                                                 | Debug |
| Run of the rules on an import: rows, how many got a category, how long                                                      | Debug |
| Rules could not run; they suggest nothing, so an import still works                                                         | Warn  |
| Rule skipped, by id: its pattern is refused, or a description is too long                                                   | Warn  |
| Search for transfers failed; it suggests nothing, so an import still works                                                  | Warn  |

A module logs through the document's `report`, and a refused command is offered to each module's `logRefusals`, unless the document has logged it itself. The main process checks a command's kind by pattern, as it does module names, because it does not list the modules' commands.
