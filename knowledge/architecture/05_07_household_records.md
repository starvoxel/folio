---
section: '05.07'
title: 'Household records and rules'
lifecycle: published
tags: [structure, domain, household]
key_files:
  - packages/core/src/modules/household/transaction.ts
  - packages/core/src/modules/household/transaction-commands.ts
  - packages/core/src/modules/household/pending-commands.ts
  - packages/core/src/modules/household/suggest-pairs.ts
  - packages/core/src/modules/household/transfer-commands.ts
  - packages/core/src/modules/household/category-commands.ts
  - packages/core/src/modules/household/category-templates.ts
  - packages/core/src/modules/household/copy-setup.ts
  - packages/core/src/modules/household/rules/rule-engine.ts
  - packages/core/src/modules/household/rules/rule-order.ts
  - packages/core/src/modules/household/rules/pattern.ts
  - packages/core/src/modules/household/rules/rule-commands.ts
  - packages/core/src/modules/household/recategorize.ts
  - packages/core/src/modules/household/classify.ts
  - packages/core/src/modules/household/pending-transactions.ts
  - packages/core/src/modules/household/line-commands.ts
  - packages/core/src/modules/household/rules/rule-impact.ts
  - packages/core/src/modules/household/rules/remove-rules.ts
  - packages/core/src/modules/household/match-transfers.ts
  - packages/core/src/modules/household/transfer-answers.ts
---

> What the Household module does with its transactions, transfers, categories and rules. The records themselves are drawn in [09.03 Shared records and the household module](09_03_shared_records_and_household.md#records).

## Transactions

A `Transaction` is a bank row and its lines (AD-6). Only an import adds one ([AD-8: Import is a pipeline of pure stages](09_01_core_model_and_rules.md#ad-8-import-is-a-pipeline-of-pure-stages)). When its bank gives the merchant a category or code, it keeps that text for rules to match (C1.4). The raw row text of its fingerprint stays in the file's `transactions` part, never in a log, an error or an audit entry.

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
- **Clearing** (I1.28): each pending transaction keeps the day of the import that last listed it. [Staging](05_06_import.md#staging) says when a file that no longer has it removes it; no time limit does without an import. An import that finds nothing new can still be confirmed, to move that day on.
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

## Rules

The order rules run in is [AD-9: Rules run in a computed order](09_01_core_model_and_rules.md#ad-9-rules-run-in-a-computed-order).

```mermaid
flowchart LR
  line["Line"] --> manual{"Categorized<br/>by hand?"}
  manual -->|"yes (C1.11)"| keep["Keep its category"]
  manual -->|no| next["Try the rules<br/>in order"]
  next -->|first that fits| set["That rule's category"]
  next -->|none fits| none["No category"]
```

_Saving a rule_ also recategorizes past lines, in open months only (C1.12), when a rule is added, edited, reordered or switched on:

```mermaid
flowchart TD
  line["Line in an open month,<br/>not set by hand"] --> same{"Same winning rule<br/>and category?"}
  same -->|yes| keep["Unchanged"]
  same -->|no| other{"Does a rule<br/>fit now?"}
  other -->|yes| set["That rule's category"]
  other -->|no| mine{"Was it set by the rule<br/>that no longer fits?"}
  mine -->|yes| none["Uncategorized"]
  mine -->|no| keep
```

Switching a rule off or deleting it changes no line. The preview of a change (C1.8, C1.9) is the function that makes it, so the two cannot disagree; it also names the changed rules passed over at the limit below, for the caller to log. A rule is refused when its category is archived, or when it names an account or provider profile the budget does not have, and deleting an account or a profile deletes the rules that name it.

Rules read the transaction, never the statement's columns. Something else a bank gives that rules should match becomes a field of the transaction, and profiles name its column; the merchant category (C1.4) is the first. It is the bank's own text, so a rule on one bank's word does not fit another bank's word for the same thing.

Limits bound the work of a match, so no timer is needed: 200 characters and 500 compiled steps for a pattern, 500 characters for a description. A rule whose pattern meets a longer description is passed over and reported. A pattern from a file that the engine refuses never matches and is reported, so it cannot stop the budget opening.

_Logging._ The core does not log. The caller logs what a run returns ([the log](09_07_host_interface.md#the-file-event-log)), never a pattern or a description.

_Status._ The engine, the commands, the preview of a change and the run on imports are built. The Rules screen comes with the [categorization plan](../../plans/categorization.md). The screen will group rules by category and provider profile, search them, show match counts and the last match, and flag rules unused for 12 months or shadowed (never able to win). The shadow check compares two rules at a time, so it can miss one but never names a rule that can win.

## Classifying a line

Why there is one classifier is [AD-3: One classification entry point, frozen at close](09_01_core_model_and_rules.md#ad-3-one-classification-entry-point-frozen-at-close).

```mermaid
flowchart TD
  line["Line"] --> fraud{"Confirmed fraud?"}
  fraud -->|yes| excluded["Excluded"]
  fraud -->|no| own{"In an account excluded<br/>from analysis?"}
  own -->|yes| excluded
  own -->|no| pair{"Confirmed pair, or<br/>into an investment?"}
  pair -->|"pair, into an excluded account"| setting["Savings or spending,<br/>by that account's setting"]
  pair -->|"investment (T1.6)"| savings["Savings"]
  pair -->|"any other pair"| neutral["Neutral transfer"]
  pair -->|no| marked{"Marked as a<br/>transfer out? (T1.13)"}
  marked -->|yes| mark["Savings or spending,<br/>as marked"]
  marked -->|no| income{"Category<br/>under Income?"}
  income -->|yes| in["Income"]
  income -->|no| spending["Spending in its category;<br/>a refund is negative"]
```

Money coming back out of an excluded account is a neutral transfer; only money going in takes the account's setting.
