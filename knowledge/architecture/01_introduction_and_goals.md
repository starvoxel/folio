---
section: '01'
title: 'Introduction and Goals'
lifecycle: draft
tags: [overview]
key_files:
  - packages/core/src/commands/lock-guard.ts
  - apps/desktop/src/main/atomic-write.ts
  - packages/renderer/src/session/file-session.ts
  - apps/desktop/src/main/hardening.ts
  - .github/workflows/privacy-capture.yml
---

> What Folio is, the quality goals its architecture serves, and who cares about them.

## Requirements overview

A desktop app a household opens once a month to import every account's transactions from CSV, check them, and see where the money went, how it compares to normal, and how net worth is moving. Closing a month locks its numbers. The product requirements are in [knowledge/product/month-end-review.md](../product/month-end-review.md) and its per-area docs; this architecture does not restate them.

The flow is Import → Categorize → Review → Close. Most of the system's difficulty comes from one promise: a closed month's totals never change unless it is deliberately reopened. Rules, category merges, account settings, transfer pairing, undo, imports and fraud marking can all move numbers, and none of them may move a locked month's.

## Quality goals

Each goal states its target, then what exists today. Targets that rest on unbuilt features (closing, the classifier, undo) are planned.

| Priority | Goal                     | Motivation                                                                                              | Target                                                                                                                                                                                                                                                 | Built so far                                                                                                                                                                                    |
| -------- | ------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Locked-month stability   | The PRD's primary success measure; trends are worthless if past months drift                            | A locked month's totals and drill-downs are identical across every view, every app version, and after any sequence of edits, imports, rule changes and undos in other months (A1.14), covered by property tests over the classifier and the lock guard | The lock guard refuses any change set that touches a locked month. Closing, the classifier and the undo history are planned                                                                     |
| 2        | Data safety              | One household's whole financial history lives in one file                                               | No crash, power loss or sync-client interference leaves a half-written file. Saves are atomic, backups are kept, and opening a corrupt file reports it and offers a backup (H1.10, H1.11)                                                              | Atomic writes, backups and the lock file are built in the desktop main process, and opening a damaged file reports the failure and finds the newest backup in the file session                  |
| 3        | Privacy                  | Data never leaves the computer unless the household opts in (H1.12)                                     | No network access in normal operation; the app opens no listener; an automated network capture shows nothing leaving the machine whenever a change could alter the app's network behaviour; no dependency phones home (AD-18)                          | The renderer and process are hardened. The capture runs on Linux, Windows and macOS runners when the Electron version, the lockfile, the hardening or the capture itself changes, and on demand |
| 4        | Testability              | Much of the code is written and reviewed by AI agents; correctness must be checkable by machine         | Domain logic lives in a UI-free package with full unit tests; unit, integration, architecture and end-to-end tests each run on their own; end-to-end tests can run and mimic user interactions remotely and reliably (AD-16)                           | Built: the UI-free `core` package with a tested boundary, and all four kinds of test, with end-to-end tests driving the packaged app                                                            |
| 5        | Replaceable presentation | The UI libraries and the desktop shell change faster than the domain, and a web version is wanted later | The design system and the platform host sit behind app-owned interfaces, so swapping either, or adding a web host, touches no domain code (AD-15, AD-19)                                                                                               | The `HostApi` and `FileStore` interfaces, the Electron host and an in-memory mock are built, and Fluent UI types are confined to `src/ui/fluent`. The web host is planned                       |

## Stakeholders

| Role                   | Concern                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Household members      | Honest totals, little manual sorting, numbers that stay put once a month is closed, data that stays private |
| Product owner (Jeremy) | Decides product and architecture trade-offs; approves plans                                                 |
| AI engineering agents  | A codebase whose rules tests and analyzers enforce, and a running app they can drive to validate their work |
