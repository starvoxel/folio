---
section: '08.01'
title: 'Domain model'
lifecycle: published
tags: [crosscutting, domain]
key_files:
  - packages/core/src/modules/household/transfer-decision.ts
  - packages/core/src/modules/household/category.ts
  - packages/core/src/modules/household/rules/rule.ts
  - packages/core/src/domain/money.ts
  - packages/core/src/domain/clock.ts
  - packages/core/src/modules/household/transaction.ts
  - packages/core/src/shared/account.ts
  - packages/core/src/shared/account-rules.ts
  - packages/core/src/shared/observation.ts
  - packages/core/src/commands/observation-commands.ts
  - packages/core/src/modules/household/household-account.ts
  - packages/core/src/modules/household/account-settings.ts
  - packages/core/src/modules/household/account-balance.ts
  - packages/core/src/modules/household/starting-balance.ts
  - packages/core/src/modules/household/preference-commands.ts
---

> Value types, and the records of the shared core and the household module.

## Value types

| Value       | Type                              | Rule                                                                                                                                                                                                |
| ----------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Money`     | Branded `number`, whole cents     | Helpers throw when a result is not a safe integer (about ±$90 trillion). Decimal text becomes cents without a float: lint bans `parseFloat` in the core, and review catches other float arithmetic. |
| `LocalDate` | Branded string, `YYYY-MM-DD`      | The domain never uses JavaScript's `Date`, because of its time-zone and daylight-saving pitfalls.                                                                                                   |
| `YearMonth` | Branded string, `YYYY-MM`         | As above.                                                                                                                                                                                           |
| Ids         | Branded UUID, `crypto.randomUUID` | Copying from another file and merging never collide.                                                                                                                                                |
| Now         | An injected `Clock`               | Coverage and "current month" logic can be tested.                                                                                                                                                   |

A brand is a label only the compiler sees: `type Cents = number & { readonly __brand: 'Cents' }`. The value stays a plain number at runtime, but the compiler refuses a bare `number` in its place, and the only way to make one is a function that checks its input. The nearest idea in C# is a small `readonly struct`, without the runtime cost.

## Transactions and lines

Why a transaction has lines is [AD-6: Transactions have lines](09_01_core_model_and_rules.md#ad-6-transactions-have-lines). A transaction the bank has not posted yet is marked pending; [Pending transactions](05_07_household_records.md#pending-transactions) says what that changes. [Records](#records) draws them.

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
  ACCOUNT {
    string name
    AccountType type
    PersonIds owners
    ArchivePeriods archivePeriods
    StartingBalance startingBalance "optional"
  }
  HOUSEHOLD-SETTINGS {
    string provider "optional"
    boolean includeInAnalysis
    TransferTreatment transferTreatment
    number importOrder "optional"
  }
  OBSERVATION {
    LocalDate date
    Money value
    ObservationSource source
    string note "optional"
  }
  TRANSACTION {
    LocalDate date
    string description
    string merchantCategory "optional"
    Money amount
    SourceFingerprint source "file, line and raw text"
    boolean pending
    LocalDate pendingSeenOn "optional"
    SuspiciousFlag suspicious "optional"
    FraudMark fraud "optional"
    string note "optional"
  }
  LINE {
    Money amount
    CategorySetBy setBy
  }
  CATEGORY {
    string name
    Id parentId "the category above it, if any"
    boolean isArchived
  }
  RULE {
    string profileId "optional"
    RuleConditions conditions
    number priority
    boolean isDisabled
  }
  TRANSFER-DECISION {
    string kind "confirmed, dismissed or marked out"
    TransferDestination destination "marked out only"
  }
```

Accounts and observations belong to the shared core; the rest belong to the household module. Ids and the references the lines stand for are left out. An observation may value a net worth entry instead of an account.

## Accounts and their household settings

An `Account` needs no module: its household settings are a separate record under the same id, so an account can exist and be archived with none. Editing the household fields of such an account is refused, and deleting an account removes its settings, its observations and the rules that name it in the same change set.

- `owners` lists people's ids: none is the household, two make a joint account. No people record exists yet, so an unknown id is kept.
- Investments, mortgages and other loans are net worth entries, never account types.
- Archiving is a list of dated periods, because whether an account counts in a month depends on them (S1.14, S1.15).

## Observations

An `Observation` is a dated value of an account or a net worth entry, true at the end of its day. A file's balance, a confirmed balance and a typed valuation are all this one record, told apart by `source`.

- The value at a date is the latest one on or before it. On one date the person's word beats a file, then the later-added wins. A later observation never changes an earlier lookup.
- Adding or removing one touches its date's month, so a locked month refuses it. Removing one is also refused while a carried module mentions it ([08.03 Modules in one file](08_03_module_rules.md#modules-in-one-file)). Only an import's balances carry the month on the change part itself ([AD-5](09_02_commands_and_undo.md#ad-5-undo-replays-month-tagged-change-sets)).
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

## Provider profiles

Deleting a provider profile deletes its rules, clears it from the accounts that name it and leaves their transactions alone.
