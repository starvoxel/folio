# PRD: Folio

Source: product write-up of 2026-11-02 (Jeremy). Per-area requirements live in the linked docs; this file owns the shared context.

This PRD is the list of what is left to build for v1. It is not kept long term: when an area ships, product docs replace its file ([product docs site plan](../../plans/product-docs-site.md), "From PRD to product docs").

## Problem

Our household spreads money across credit cards, chequing, savings and investments. Reviewing a month means exporting each account, sorting transactions by hand, and guessing at totals that double-count transfers and card payments. Past months drift as data is re-sorted, so trends are untrustworthy.

## Users

One household, several members sharing one budget file. All members have equal access; there are no per-person views, roles or logins.

## Goals and non-goals

- Goals
  - One place for every account via CSV, with no bank logins.
  - Little manual sorting: automatic categorization where every fix teaches a rule.
  - Honest totals: transfers and card payments never double-counted; savings apart from spending.
  - A month-end ritual: review, note, then close and lock the month.
  - Reporting: each month vs last month and vs average; net worth over time.
- Non-goals (v1): see [Later versions and out of scope](#later-versions-and-out-of-scope).

## Constraints

| Area         | v1 choice                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform     | Desktop app for Windows and macOS (Linux is not a v1 target, see [Later versions](#later-versions-and-out-of-scope))                                 |
| Users        | One household sharing the file                                                                                                                       |
| Storage      | Local budget file opened like a document, with the `.folio` extension; may sit in a shared folder                                                    |
| Saving       | Autosave every X minutes (configurable) plus manual save; undo/redo for the session                                                                  |
| Data sources | CSV only                                                                                                                                             |
| Privacy      | Data stays in the file on our computers; nothing leaves unless opted in; no bank connections. No telemetry is an assumption, implied by the write-up |
| Currency     | One currency, in dollars; all accounts are assumed to use the same currency                                                                          |
| Concurrency  | Two simultaneous editors not handled                                                                                                                 |

## Success measures

- Totals of a closed month never change unless it is deliberately reopened (the primary measure).
- Assumption, not in the write-up: categorization effort falls month over month, with manual fixes per import trending down as rules accumulate.
- Assumption, not in the write-up: a month can be imported, reviewed and closed without leaving the app or editing a spreadsheet.

## Product structure

Folio is a set of modules that share one file. Each module works alone, and the modules feed one another where both are on. The areas below belong to the first two modules.

| Module      | Status | Areas or ideas                                                                                                         |
| ----------- | ------ | ---------------------------------------------------------------------------------------------------------------------- |
| Household   | v1     | S, I, C, T, M, A and H below: accounts, import, categories, transfers, month-end review, reporting, shell and settings |
| Net worth   | v1     | N below; usable with no Household module, from hand-entered balances                                                   |
| Investments | Later  | Tracking and estimating                                                                                                |
| Retirement  | Later  | A retirement calculator                                                                                                |

- A file records which modules it holds and which are on. A module can be switched on at any time; switching it off hides it and keeps its data. A module the app does not know is kept untouched.
- One close covers every module that is on: closing a month checks and freezes each one's figures, and reopening is one guarded action.
- An account has an owners list of person ids: empty means the household, and a joint account lists two. v1 has no person records and no per-person views, so the list stays empty; it exists so tax room and retirement can be per person later without changing the file.
- Ideas that need more than one module, all Later: a TFSA, FHSA and RRSP room calculator; a retirement budget from current household spending; retirement savings goals compared with actual contributions.
- Architecture: [AD-2](../architecture/09_05_budget_file.md#ad-2-the-budget-file-is-a-zip-of-json-and-jsonl-parts) and the [modular file foundation plan](../../plans/modular-file-foundation.md).

## Feature areas

| Area | Doc                                                                       | Covers                                                       |
| ---- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| S    | [Setup and accounts](month-end-review-setup.md)                           | New file, accounts, opening balances, category templates     |
| I    | [Importing](month-end-review-import.md)                                   | CSV intake, provider profiles, preview, duplicates, coverage |
| C    | [Categorization](month-end-review-categorization.md)                      | Categories, rules, splits, uncategorized list                |
| T    | [Transfers, savings and excluded accounts](month-end-review-transfers.md) | Pairing, exclusions, how money into an account counts        |
| M    | [Month-end review and locking](month-end-review-close.md)                 | Review queue, notes, checklist, close, reopen                |
| A    | [Reporting](month-end-review-analysis.md)                                 | Month breakdown, money in/out, category trends, averages     |
| N    | [Net worth](month-end-review-net-worth.md)                                | Month-end balances, free-form entries, history               |
| H    | [App shell and settings](month-end-review-shell.md)                       | Start screen, navigation, undo/redo, settings, backups       |

Visual design: [design notes](month-end-review-design.md) derived from the HTML prototype in `design/`.

Net worth (N) requirements are all "should" because the area ships after the core views, even where a "must" in another area (M1.5, M1.11) references it; those "must"s apply once N ships.

Priority: areas S, I, C, T, M, A, H are the core month-end views and ship first; N ships after them (ranked below spending trends).

## Requirement IDs

An ID keeps its meaning for as long as this PRD exists: plans, tests and architecture docs cite it, so it is never renumbered, reused or given a letter suffix. When an area's file is deleted, its IDs leave the code and docs with it.

- A new requirement takes the next unused number in its area (H1.18 after H1.17), wherever it sits in the table. Table order is for reading only.
- A requirement that refines or splits an existing one may take a child ID one level down (H1.6.1, H1.6.2). The parent keeps its meaning, and children do not nest further.
- A removed requirement keeps its number, struck out or marked withdrawn, and is not reused. Gaps in the numbering (such as M1.8 and I1.19) are retired IDs, not mistakes.

## Monthly flow

Import → Categorize → Review → Close. Review sends unresolved items back to Categorize. Closing feeds trend and net worth history. Reopening is possible but deliberately rare and guarded ([M](month-end-review-close.md)).

Months are calendar months; statements are not. Each transaction is filed under its own date, so one file can add to two months, and each account tracks how far its data is covered.

## Later versions and out of scope

| Item                                                               | Status                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------- |
| Investments and Retirement modules, and features that span modules | Later                                                   |
| Budget targets and goals per category                              | Version 2                                               |
| PDF statement import (reuses the preview step)                     | Later                                                   |
| Bulk tagging across categories                                     | Later                                                   |
| Optional file password and encryption                              | Later                                                   |
| Printable month summary and CSV export                             | Later                                                   |
| Opt-in online merchant lookup                                      | Later; research first                                   |
| Two people editing at once                                         | Not handled in v1                                       |
| Direct bank connections                                            | Out of scope                                            |
| More than one currency                                             | Out of scope                                            |
| Linux desktop                                                      | Later; best effort after Windows and macOS              |
| Server backend for the budget data, instead of a local file        | Later; not built in v1; opt-in and household-controlled |
| Web app (read-only first)                                          | Later, after the desktop core                           |
| Phone app                                                          | Later; not required                                     |

## Assumptions and open questions

No open questions. Resolved: the budget file format is defined in the [architecture decisions](../architecture/09_architecture_decisions.md) (decided 2026-11-05).

Assumptions made while detailing the areas (each is a stated default, change freely):

1. Each area's detailing was done from the write-up alone; requirements the write-up did not specify are labelled in that area's doc under "Assumptions".
2. All accounts use the same currency. Amounts are stored and compared in exact cents of that currency; no floating point.
3. A "month" is the calendar month of the transaction's posted date.
4. Autosave never changes a locked month; the only path to change one is reopen.
5. v1 targets Windows and macOS only. Linux was de-prioritized by Jeremy on 2026-11-12 because supporting it adds cost; it is a later, best-effort platform. A server-backed data store instead of a local file is wanted in a later version and is not part of v1; keeping the data layer from assuming a local file where that costs nothing is a design preference, not a requirement.
