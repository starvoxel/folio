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
  - packages/core/src/modules/household/copy-categories.ts
  - packages/core/src/modules/household/transaction.ts
  - packages/core/src/modules/household/transaction-commands.ts
  - packages/core/src/modules/household/category-commands.ts
  - packages/core/src/modules/household/household-preferences.ts
  - packages/core/src/modules/household/preference-commands.ts
  - packages/core/src/modules/household/suggest-pairs.ts
  - packages/core/src/modules/household/match-transfers.ts
  - packages/core/src/modules/household/transfer-decision.ts
  - packages/core/src/modules/household/transfer-commands.ts
  - packages/core/src/modules/household/transfer-answers.ts
  - packages/renderer/src/modules/household/transfers/transfer-view.ts
  - packages/renderer/src/modules/household/transfers/transfers-content.tsx
  - packages/renderer/src/modules/household/transfers/transfer-list.tsx
  - packages/renderer/src/modules/household/transfers/line-detail.tsx
---

> How the records the shared core and the household module keep are built on the command seam of AD-4. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## Accounts and their household settings

An `Account` is the shared core's record: `id`, `name`, `type`, `owners`, `archivePeriods` and the starting balance. Its household settings (`provider`, `includeInAnalysis`, `transferTreatment`, and `importOrder`, the place of its latest import among all imports) are a `HouseholdAccount` keyed by the account's id in the household `account-settings` part, so an account exists and archives with none (`addAccount` with `household: null`; omitted means the type's defaults). `owners` is a list of bare `Id<'Person'>`: empty is the household, two make a joint account, an id nothing explains is kept, and a repeat is refused. Editing household fields of an account with no settings is refused (`noHouseholdSettings`), and deleting an account removes its settings in the same change set. The account types are `chequing`, `savings`, `creditCard` and `other`; investments, mortgages and other loans are net worth entries, so no type or default refers to one. The core applies the change parts of its own records, and `HOUSEHOLD_CHANGES` those of the household's; any part is inverted by swapping its before and after.

An account's archive history is a list of dated periods, and `isIncludedInMonth` reads it (S1.14, S1.15).

## Observations

A dated value for a subject (an account or a net worth entry) is one `Observation`: `id`, `subject`, `date`, `value`, `source` (`imported`, `confirmed` or `entered`; `imported` is any file import, not only CSV) and an optional note. The known balance of an imported file, a confirmed balance and a typed valuation are all this record. `latestAtOrBefore` finds a subject's value as it stood at the end of a day (on one date the person's word beats a file, and among equals the later-added wins; a later observation never changes an earlier lookup) and `observationsFor` lists them. `addObservation` and `removeObservation` tag the month of the observation's date, so a locked month refuses them; deleting an account removes its observations in the same change set. The subject is not checked against accounts, since an entry belongs to another module. `confirmImport` also writes a file's known balances as month-tagged `imported` observations, though nothing calls it outside tests until the import dialog (CSV import milestone 4).

## Transactions

A `Transaction` is the household module's record of a bank row (AD-6): `id`, `accountId`, `date`, `description`, signed `amount`, the `source` fingerprint (file hash, line number, raw row text; the raw text stays in the file's `transactions` part only), one or more `lines` (amount, category or null, and `setBy`: `none`, `manual` or `rule`) that sum to the amount, the `suspicious` flag (the codes staging gave, and whether the person dismissed it) and the `fraud` mark with its note. Only an import adds transactions (`confirmImport`, [09_01_core_model_and_rules.md](09_01_core_model_and_rules.md#ad-8-import-is-a-pipeline-of-pure-stages)). `dismissSuspicious` dismisses an open flag (I1.22, so it does not reach the review queue of I1.23) and `confirmFraud` marks a transaction as fraud with a required note; the classifier then excludes it from every total (AD-3). Each is one part tagged with the transaction's month, so a locked month refuses it and it can be marked only through the guarded reopen. An account with transactions cannot be deleted or change type: the commands read the model's transactions.

## Transfers

`suggestPairs` (`suggest-pairs.ts`) finds lines of equal and opposite amounts on two accounts within the household's transfer window (`householdPreferences.transferWindowDays`, 5 by default and 0 to 31, changed by `setTransferWindow`). It runs over every undecided line, not one month's, because the closest match of a line may be in the month before. The closest dates win and a tie goes to the earlier-imported line; a match that lost is still returned, marked as an alternative. Suggestions are worked out each time and never stored, so a new window or more imports need no migration. `undecidedLines` leaves out confirmed fraud and whatever the caller says is decided. `findTransfers` (`match-transfers.ts`) is the search over the whole budget; it names the locked month a side is in and leaves out pairs with both sides locked. `openLines` lists the lines a transfer can still be made of, and `pairCandidates` those one of them can be paired with by hand.

Only decisions are stored: `transfers` holds `TransferDecision` records, each with an id, a kind and the lines it names by transaction id and position (`LineRef`). `confirmed` and `dismissed` name both sides of a pair, and `markedOut` one line with its destination: savings, spending or an investment's entry id, which is not checked because another module owns it. The commands are in `transfer-commands.ts`. `confirmPair` takes a suggestion or two lines picked by hand, however far apart, but always equal and opposite, on two accounts, not confirmed fraud and in no other transfer; it replaces an earlier dismissal. `dismissPair` keeps the pair from being suggested again and leaves each line free to match another. `unpair` and `unmarkTransferOut` take a decision back. A command touches the month of every line it names, so a pair with a locked side is refused by the lock guard with the month (T1.11). `transferAnswers` indexes the decisions for the classifier and the search; a pair whose other transaction a damaged file lost answers nothing. When a transaction is later split into lines, that command has to keep these positions true.

The Transfers view (`packages/renderer/src/modules/household/transfers/`) is on the Transactions page until the transactions themselves are, and then beside them. `transfer-view.ts` works out one list of suggestions and decisions, and the chosen month's lines that no decision covers, suggested ones included, since a line can be paired another way. `TransferList` shows it, and the review queue is to reuse it (transfers plan, decision 2). The view searches when it opens and after every change. An investment cannot be chosen as a destination yet, because the budget has no net worth entries.

## Balances and the starting balance

An account may carry a starting balance (S1.5): a signed amount and a date that stays empty until the first import is confirmed, when that `confirmImport` sets it to the day before the earliest imported row (`dateStartingBalance` sets one by hand); until then it can be entered, changed or skipped with `setStartingBalance`. A credit card is entered as an amount owed, typed positive, and stored negative. The current balance (S1.18) is the latest known balance (a file's balance column, a confirmed figure, or the dated starting balance; on one date the person's word wins over a file, which wins over a guess) plus the transactions dated after it, or `unknown` so the screen can offer to enter one. It reads the account's history through a narrow `AccountActivity` shape, which `accountActivity` fills from the model: the account's transactions and its observations (an `imported` one counts as a file's balance, a `confirmed` or `entered` one as the person's word). The covered-through date (I1.12) is the latest of those transactions, so an import or its undo moves it with nothing stored. The account detail (S1.17) collects it with the covered-through date, type and household settings (null when it has none), `pickableAccounts` leaves archived accounts out of pickers, and `snapshotAccountSettings` copies every household account's analysis settings so a month can freeze them when it closes, out of reach of later edits to the live account.

## Category templates and copying

The two starter category sets (Simple, Detailed household; every Detailed main category has subcategories) are bundled data in `packages/core/src/modules/household/`, and `instantiateTemplate` gives them fresh ids, Income keeping its fixed one. `applyTemplate`, in `category-commands.ts` with the other category commands, replaces the whole category set with a given list, checked for empty names, repeated ids, a third level and a missing Income, and refused with `categoryInUse` once anything refers to a category. That is read from the model (`categoriesInUse`), not passed in by the caller: today it finds the categories of transaction lines, and the plans that add rules and months extend it without touching the commands or their callers. Setup lets the person switch categories off or edit them before applying; what is switched off is simply left out of the list, and later edits use the add, rename and remove commands. Copy from an existing file reads the other file through `decodeFolio` and keeps only its categories, with fresh ids, so its accounts, transactions and months never come across and a damaged or newer file fails as it does everywhere else. Rules are not copied yet: they have no schema until the categorization plan.
