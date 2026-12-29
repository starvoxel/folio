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

A desktop app a household opens once a month to import every account's transactions, check them, and see where the money went, how it compares to normal, and how net worth is moving. The [product requirements](../product/month-end-review.md) own the detail.

```mermaid
stateDiagram-v2
  direction LR
  state "Open month" as open {
    direction LR
    [*] --> Import
    Import --> Categorize
    Categorize --> Review
  }
  state "Locked month: totals never change" as locked
  [*] --> open
  open --> locked: close
  locked --> open: guarded reopen, with a reason
```

Import and confirming transfers are built; the rest is planned. Most of the difficulty is in the lock. Rules, category merges, account settings, transfer pairing, undo, imports and fraud marking can all move numbers, and none of them may move a locked month's.

## Quality goals

| Priority | Goal                                                                                                               | Target                                                                                                                                                                                                                | Built so far                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Locked-month stability: trends are worthless if past months drift                                                  | A locked month's totals and drill-downs are identical in every view and app version, after any edits, imports, rule changes and undos in other months (A1.14); property tests cover the classifier and the lock guard | The lock guard and the classifier. Closing and undo are planned                                                                                |
| 2        | Data safety: one file holds the household's whole financial history                                                | No crash, power loss or sync client leaves a half-written file. Backups are kept, and a corrupt file is reported with a backup to open instead (H1.10, H1.11)                                                         | Atomic saves, backups and the lock file. The file session reports a damaged file and finds its newest backup; offering it on screen is planned |
| 3        | Privacy: data leaves the computer only if the household opts in (H1.12)                                            | No network access in normal operation, no listener, and no dependency that phones home; a network capture proves it whenever a change could alter it (AD-18)                                                          | The hardening, and captures on Linux, Windows and macOS runners                                                                                |
| 4        | Testability: AI agents write and review much of the code, so machines must be able to check it                     | Domain logic is UI-free and fully unit tested; each kind of test runs on its own; end-to-end tests drive the app reliably without a person (AD-16)                                                                    | The UI-free `core` with an enforced boundary, and all four kinds of test                                                                       |
| 5        | Replaceable presentation: UI libraries and shells change faster than the domain, and a web version is wanted later | Swapping the design system or the host, or adding a web host, touches no domain code (AD-15, AD-19)                                                                                                                   | `HostApi` and `FileStore` with an Electron host and a mock; Fluent UI types confined to `src/ui/fluent`. The web host is planned               |

## Stakeholders

| Role                   | Concern                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Household members      | Honest totals, little manual sorting, closed months that stay put, private data              |
| Product owner (Jeremy) | Decides product and architecture trade-offs; approves plans                                  |
| AI engineering agents  | Rules that tests and analyzers enforce, and a running app they can drive to check their work |
