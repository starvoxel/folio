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
  - packages/core/src/modules/household/changes.ts
  - packages/core/src/modules/household/model-check.ts
  - packages/core/src/modules/household/account-balance.ts
  - packages/core/src/modules/household/category.ts
  - packages/core/src/modules/household/category-templates.ts
  - packages/core/src/modules/household/category-usage.ts
  - packages/core/src/modules/household/copy-setup.ts
  - packages/core/src/modules/household/transaction.ts
  - packages/core/src/modules/household/transaction-commands.ts
  - packages/core/src/modules/household/pending-commands.ts
  - packages/core/src/modules/household/pending-transactions.ts
  - packages/core/src/modules/household/starting-balance.ts
  - packages/renderer/src/modules/household/import/missing-pending-list.tsx
  - packages/renderer/src/modules/household/import/pending-list.tsx
  - packages/core/src/modules/household/category-commands.ts
  - packages/core/src/modules/household/line-commands.ts
  - packages/core/src/modules/household/recategorize.ts
  - packages/core/src/modules/household/household-preferences.ts
  - packages/core/src/modules/household/preference-commands.ts
  - packages/core/src/modules/household/suggest-pairs.ts
  - packages/core/src/modules/household/match-transfers.ts
  - packages/core/src/modules/household/transfer-decision.ts
  - packages/core/src/modules/household/transfer-commands.ts
  - packages/core/src/modules/household/transfer-answers.ts
  - packages/renderer/src/modules/household/transactions-page.tsx
  - packages/renderer/src/modules/household/transfers/transfer-view.ts
  - packages/renderer/src/modules/household/transfers/transfers-content.tsx
  - packages/renderer/src/modules/household/transfers/transfer-list.tsx
  - packages/renderer/src/modules/household/transfers/line-detail.tsx
---

> How the records the shared core and the household module keep are built on the command seam of AD-4. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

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

An `Account` needs no module: its household settings are a separate record under the same id, so an account can exist and be archived with none. Editing the household fields of such an account is refused, and deleting an account removes its settings, its observations and the rules that name it in the same change set.

- `owners` lists people's ids: none is the household, two make a joint account. No people record exists yet, so an unknown id is kept.
- Investments, mortgages and other loans are net worth entries, never account types.
- Archiving is a list of dated periods, because whether an account counts in a month depends on them (S1.14, S1.15).

## Observations

An `Observation` is a dated value of an account or a net worth entry, true at the end of its day. A file's balance, a confirmed balance and a typed valuation are all this one record, told apart by `source`.

- The value at a date is the latest one on or before it. On one date the person's word beats a file, then the later-added wins. A later observation never changes an earlier lookup.
- Adding or removing one touches its date's month, so a locked month refuses it. Only an import's balances carry the month on the change part itself ([AD-5](09_02_commands_and_undo.md#ad-5-undo-replays-month-tagged-change-sets)).
- The subject is not checked against accounts, since an entry belongs to another module.

## Transactions

A `Transaction` is a bank row and its lines (AD-6). Only an import adds one ([AD-8](09_01_core_model_and_rules.md#ad-8-import-is-a-pipeline-of-pure-stages)). When its bank gives the merchant a category or code, it keeps that text for rules to match (C1.4). The raw row text of its fingerprint stays in the file's `transactions` part, never in a log, an error or an audit entry.

```mermaid
stateDiagram-v2
  direction LR
  state check <<choice>>
  [*] --> check: imported
  check --> Normal: no check tripped
  check --> Flagged: suspicious (I1.20)
  Flagged --> Dismissed: dismissSuspicious
  Normal --> Fraud: confirmFraud, note required
  Flagged --> Fraud: confirmFraud
  Dismissed --> Fraud: confirmFraud
```

Fraud leaves every total (AD-3). The commands are built; the review queue that will offer them (I1.23) is planned. A locked month refuses both, so marking one there will need the guarded reopen.

An account with transactions cannot be deleted or change type.

A person can set a line's category, split a transaction and write a note on it (C1.11, C1.13, C1.16). A split replaces all the lines, which must add up to the amount, and one line undoes it. A line that names a rule since deleted keeps its category.

## Pending transactions

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Pending: imported
  Pending --> Pending: a newer file still has it
  Pending --> Posted: a later file has the posted row (I1.26)
  Pending --> Posted: keepPending
  Pending --> [*]: removePending
  Pending --> [*]: a later file no longer has it (I1.28)
```

- **Counts** in spending and income like any other. It is left out of the account's balance and covered-through date, because the bank's balance leaves it out and it can still change.
- **Replacing** keeps the id, categories (one with none takes the category of the rule that fits the row), note, fraud mark and, where the reasons are the same, a dismissed flag. The date, amount, description, the bank's own category and fingerprint become the row's. A new amount goes on the largest line of a split; when that would empty the line or turn its sign, one line stays. A transfer that no longer cancels out is unpaired in the same change set.
- **Clearing** (I1.28): each pending transaction keeps the day of the import that last listed it. [Staging](09_01_core_model_and_rules.md) says when a file that no longer has it removes it; no time limit does without an import. An import that finds nothing new can still be confirmed, to move that day on.
- **Unresolved** (I1.27) is worked out, never stored: the account's data runs more than the waiting time (10 days by default) past the transaction's date. The account's page lists the pending ones and offers both commands.
- **Locks:** a pending transaction in a locked month never changes, nor does the amount of one paired with a line in a locked month. The same holds for a split's line in a dismissed pair, because the new amount may remove that line and the decision with it. Removing one, by hand or by an import, also removes the transfer decisions that name it, so it touches their months.

## Transfers

Only decisions are stored. Suggestions are worked out each time, so a new window or another import needs no migration.

```mermaid
stateDiagram-v2
  direction TB
  state "Suggested, not stored" as Suggested
  state "Marked as a transfer out" as Marked
  [*] --> Undecided
  Undecided --> Suggested: a line matches
  Suggested --> Confirmed: confirmPair
  Suggested --> Dismissed: dismissPair
  Undecided --> Confirmed: confirmPair, picked by hand
  Dismissed --> Confirmed: confirmPair, picked by hand
  Confirmed --> Undecided: unpair
  Undecided --> Marked: markTransferOut
  Suggested --> Marked: markTransferOut
  Marked --> Undecided: unmarkTransferOut
```

- **Suggesting** looks for equal and opposite amounts on two accounts within the household's window: 5 days by default, 0 to 31. The closest dates win and a tie goes to the earlier-imported line; a match that lost is still offered as an alternative. It searches every undecided line, because the closest match may be in the month before. A pair with both sides in locked months is left out.
- **Confirming** by hand has no date limit, but the lines must still be equal and opposite, on two accounts, not fraud and in no other transfer.
- **Dismissing** stops that pair from being suggested again. Each line may still match another or be marked out.
- **Marking out** is for money whose destination is not tracked: it names savings, spending or an investment. The investment's id is not checked, because another module owns it. No investment can be chosen yet, since the budget has no net worth entries.
- **Locks:** a decision touches the month of every line it names, so a pair with a locked side is refused, naming the month (T1.11).

A decision names a line by transaction and position. A split is therefore refused when it moves or changes a line in a confirmed or marked transfer. When a damaged file has lost one side of a pair, the decision is ignored and the other line is undecided again.

The Transfers view is on the Transactions page and searches again after every change. The review queue is to reuse its list ([transfers plan](../../plans/transfers-and-savings.md), decision 2).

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

## Categories

Archiving is how a used category goes away (C1.2). It takes a main category's subcategories with it, and Income cannot be archived. Merging is archiving with a target.

```mermaid
flowchart TD
  archive["Archive a category"] --> locked["Lines in locked<br/>months keep it"]
  archive --> target{"Target chosen?"}
  target -->|"yes, a merge"| move["Open lines and rules<br/>move to the target"]
  target -->|no| none["Open lines become uncategorized,<br/>its rules are switched off"]
```

An archived category stays in the file for the locked months and is refused for a line, a rule or a new subcategory. Only an unused one can be removed.

Unarchiving brings back the one category, and the main category above it if that is archived too. It changes no line, and its rules stay off until someone switches them on.

## Category templates and copying

- The two starter sets, Simple and Detailed household, are bundled data that get fresh ids; Income keeps its fixed one.
- Applying a set replaces every category, so it is refused once a line or a rule uses one. Setup lets the person switch categories off or edit them first.
- Copying from another file takes its categories that are not archived, its rules and its own provider profiles; categories and rules get fresh ids. A rule that names an account stays behind, and so does any rule or profile the new budget would refuse, such as a profile with a built-in one's name. Accounts, transactions and months never come across, and a damaged or newer file fails as it does everywhere else.
