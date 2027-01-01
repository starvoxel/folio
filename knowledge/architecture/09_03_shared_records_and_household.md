---
section: '09.03'
title: 'Shared records and the household module'
lifecycle: published
tags: [decisions, domain, accounts, household]
key_files:
  - packages/core/src/shared/account.ts
  - packages/core/src/shared/account-rules.ts
  - packages/core/src/shared/observation.ts
  - packages/core/src/commands/observation-commands.ts
  - packages/core/src/modules/household/household-account.ts
  - packages/core/src/modules/household/account-settings.ts
  - packages/core/src/modules/household/account-balance.ts
  - packages/core/src/modules/household/starting-balance.ts
---

> The records the shared core and the household module keep, built on the command seam of AD-4. What the household module does with them is in [05.07 Household records and rules](05_07_household_records.md). The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## Records

```mermaid
erDiagram
  ACCOUNT ||--o| HOUSEHOLD-SETTINGS : "has, by the same id"
  ACCOUNT |o--o{ OBSERVATION : "is valued by"
  ACCOUNT ||--o{ TRANSACTION : "holds"
  TRANSACTION ||--|{ LINE : "sums to"
  CATEGORY |o--o{ LINE : "categorizes"
  CATEGORY ||--o{ RULE : "is set by"
  RULE |o--o{ LINE : "categorized"
  LINE }|--o{ TRANSFER-DECISION : "is decided by"
  CATEGORY {
    Id parentId "the category above it, if any"
  }
```

Accounts and observations belong to the shared core; the rest belong to the household module. An observation may value a net worth entry instead of an account.

## Accounts and their household settings

An `Account` needs no module: its household settings are a separate record under the same id, so an account can exist and be archived with none. Editing the household fields of such an account creates them, filled in from the defaults of its type; type Other has no default, so the edit must carry the analysis choice. Deleting an account removes its settings, its observations and the rules that name it in the same change set.

- `owners` lists people's ids: none is the household, two make a joint account. No people record exists yet, so an unknown id is kept.
- Investments, mortgages and other loans are net worth entries, never account types.
- Archiving is a list of dated periods, because whether an account counts in a month depends on them (S1.14, S1.15).

## Observations

An `Observation` is a dated value of an account or a net worth entry, true at the end of its day. A file's balance, a confirmed balance and a typed valuation are all this one record, told apart by `source`.

- The value at a date is the latest one on or before it. On one date the person's word beats a file, then the later-added wins. A later observation never changes an earlier lookup.
- Adding or removing one touches its date's month, so a locked month refuses it. Only an import's balances carry the month on the change part itself ([AD-5](09_02_commands_and_undo.md#ad-5-undo-replays-month-tagged-change-sets)).
- The subject is not checked against accounts, since an entry belongs to another module.

## Balances and the starting balance

The current balance is never stored (S1.18):

```mermaid
flowchart TD
  start["Account"] --> known{"Any dated balance?<br/>file, person or starting"}
  known -->|yes| latest["Take the latest"]
  latest --> add["Add the transactions<br/>dated after it"]
  add --> balance["Current balance"]
  known -->|no| undated{"Undated starting balance<br/>and no transactions?"}
  undated -->|yes| starting["The starting balance"]
  undated -->|no| unknown["Unknown: the screen<br/>offers to enter one"]
```

On one date the person's word beats a file, which beats the starting balance.

The starting balance (S1.5) has no date until the first import is confirmed, which sets it to the day before the earliest posted row. Keeping a pending transaction as posted does the same. Until then it can be entered, changed or skipped. A credit card is entered as an amount owed, typed positive, and stored negative.

The covered-through date (I1.12) is the account's latest posted transaction, so an import or its undo moves it with nothing stored. When closing is built, a month will freeze a copy of every account's analysis settings, out of reach of later edits.
