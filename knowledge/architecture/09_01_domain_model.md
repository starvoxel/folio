---
section: '09.01'
title: 'Domain model and rules'
lifecycle: draft
tags: [decisions, domain]
key_files:
  - packages/core/src/domain/money.ts
  - packages/core/src/domain/clock.ts
  - packages/core/src/commands/apply-command.ts
  - packages/core/src/commands/command.ts
  - packages/core/src/modules/household/category-usage.ts
  - packages/core/src/modules/household/category-templates.ts
  - packages/core/src/modules/household/copy-categories.ts
  - packages/core/src/commands/change-set.ts
  - packages/core/src/commands/lock-guard.ts
  - packages/core/src/shared/account-rules.ts
  - packages/core/src/modules/household/account-balance.ts
  - packages/core/src/modules/household/household-account.ts
  - packages/core/src/modules/household/enable-household.ts
  - packages/core/src/shared/account.ts
  - packages/core/src/modules/household/category.ts
  - packages/core/src/shared/observation.ts
  - packages/core/src/commands/observation-commands.ts
  - packages/core/src/commands/module-commands.ts
---

> Decisions AD-1, AD-3, AD-4, AD-5, AD-6, AD-7, AD-8, AD-9. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-1. The whole file lives in memory

_Context._ The PRD wants document behaviour: Save, Discard, an unsaved-changes indicator, autosave on an interval, and undo that survives saving (H1.6 to H1.7). Ten years of one household is roughly 30k transactions, a few MB.

_Decision._ Opening a file loads everything into an immutable in-memory model. Edits change the model; saving serializes all of it. File size and open time get a budget: two thresholds kept in one constants file, where crossing the first warns and crossing the second fails. They are measured against a synthetic heavy household (for example 10 years at 6,000 transactions a year with splits, rules, notes and audit entries). How and where that measurement runs belongs to the separate performance-testing initiative, which may not use the regular test setup. The same thresholds can drive an in-app warning later.

_Consequences._ No database session to keep consistent with the UI; Discard is "drop the model". Memory and open time grow with history, which the size and open-time budget watches.

## AD-3. One classification entry point, frozen at close

_Context._ Many PRD requirements answer "how does this line count?" (T1.3 to T1.8, A1.7, A1.9, A1.12, I1.22, S1.14). If each view filters on its own, views will disagree, which is the untrustworthy-totals problem the product exists to fix.

_Decision._ A single classifier returns each line's treatment: `Income`, `Spending(category)`, `Savings`, `NeutralTransfer`, or `Excluded(reason)`. It asks each owning area a question, in a fixed order, without those areas knowing about each other:

1. Confirmed fraud? → `Excluded(fraud)` (FraudDetection)
2. The account's own line, and the account is excluded from analysis? → `Excluded(account)` (Accounts)
3. Confirmed transfer pair? → into an excluded account: savings or spending per that account's setting; otherwise `NeutralTransfer` (TransferPairing)
4. Transfer out with no tracked destination? → savings or spending as marked (TransferPairing; PRD T1.13)
5. Category under Income? → `Income` (Categories)
6. Otherwise → `Spending(category)`; refunds are negative spending

Closing a month stores every line's treatment plus the month's totals and net-worth values. Locked months are reported from stored data; open months are classified live.

_Amended 2026-11-29: modules._ The classifier is the household module's. Between modules the same rule holds one level up: a module publishes read-only functions in one file (household: month-end balances, average monthly spending, savings by period), and another module uses them only as optional dependencies, falling back to manual entry when the module is off. No module imports another's other files; an architecture check enforces it (AD-14).

_Consequences._ Every view agrees, because every view gets its numbers from the one classifier. Locked months are protected even against fixes to the classifier in later app versions, because their stored results no longer depend on code. Changing account flags or merging categories after a close needs no special handling. Every money feature touches the classifier. If its order grows past a handful of steps, revisit how it scales.

## AD-4. Every change is a command, checked by one lock guard

_Decision._ All mutations are command objects that produce a change set. Before a change set is applied, one lock guard computes the months it touches and refuses it if any is locked. Domain types also refuse edits to locked lines as a second check. This makes C1.12, H1.8, I1.11 and T1.11 one check rather than many.

_Consequences._ No code path may mutate the model except through a command; the UI, the importer and undo all use the same path.

_Amended 2026-11-29: modules._ A month has one state in the shared calendar, and closing covers every enabled module: each module's `CloseParticipant` adds its checklist items and freezes its own figures in its own part, keyed by month. The lock guard refuses a change to any module's data in a closed month. Module commands register in the same kind-to-planner map. Switching a module on adds its items to open months only; switching it off keeps its data and leaves closed months as frozen.

_Implementation._ `applyCommand` in `packages/core/src/commands/` looks the command's kind up in one map of kind to planner function (a new command is one entry and one function; the type forces an entry per kind), which plans it into a change set, runs `checkLocks` on its `touchedMonths`, then applies it; the model is never changed in place. Callers supply ids and dates, so a command is deterministic. Each part records an entity's value and list position before and after, so `invertChangeSet` restores the model exactly (a property test checks this). Account and category parts are `global` (AD-5); month-scoped parts arrive with the plans that own months. The transaction check an account rule needs (delete, change type) comes in through `CommandContext`, since transactions belong to a later plan. So does the list of carried modules that mention an account, which refuses a delete (AD-2). An account's archive history is a list of dated periods, and `isIncludedInMonth` reads it (S1.14, S1.15).

_Accounts split (foundation milestone 3)._ An `Account` is the shared core's record: `id`, `name`, `type`, `owners`, `archivePeriods` and the starting balance. Its household settings (`provider`, `includeInAnalysis`, `transferTreatment`) are a `HouseholdAccount` keyed by the account's id in the household `account-settings` part, so an account exists and archives with none (`addAccount` with `household: null`; omitted means the type's defaults). `owners` is a list of bare `Id<'Person'>`: empty is the household, two make a joint account, an id nothing explains is kept, and a repeat is refused. Editing household fields of an account with no settings is refused (`noHouseholdSettings`), and deleting an account removes its settings in the same change set. The account types are `chequing`, `savings`, `creditCard` and `other`; investments, mortgages and other loans are net worth entries, so no type or default refers to one. Change parts are applied and inverted through one map per kind.

_Observations (foundation milestone 4)._ A dated value for a subject (an account or a net worth entry) is one `Observation`: `id`, `subject`, `date`, `value`, `source` (`imported`, `confirmed` or `entered`; `imported` is any file import, not only CSV) and an optional note. The known balance of an imported file, a confirmed balance and a typed valuation are all this record. `latestAtOrBefore` finds a subject's value as it stood at the end of a day (on one date the person's word beats a file, and among equals the later-added wins; a later observation never changes an earlier lookup) and `observationsFor` lists them. `addObservation` and `removeObservation` tag the month of the observation's date, so a locked month refuses them; deleting an account removes its observations in the same change set. The subject is not checked against accounts, since an entry belongs to another module. Nothing writes observations yet but tests.

_Layout and module commands (foundation milestone 5)._ Core sources sit in `shared/` (accounts, observations, the module contract), `modules/household/` (categories, account settings, balance, templates, its part declarations and schemas; `modules/networth/` holds the net worth part) and `budget/` (the composed `BudgetModel`), beside `domain/`, `commands/` and `file/`. `settings.enabledModules` lists the modules switched on; `enableModule` and `disableModule` change it as one change-set part each, with the empty parts and the Income category created on enable and an exact inverse for undo. `createBudget` takes the modules to enable (both shipped ones by default; a file without Household has no categories).

_Accounts in practice (Setup and accounts milestone 5)._ An account may carry a starting balance (S1.5): a signed amount and a date that stays empty until the first import is confirmed, when `dateStartingBalance` sets it to the day before the earliest imported row; until then it can be entered, changed or skipped with `setStartingBalance`. A credit card is entered as an amount owed, typed positive, and stored negative. The current balance (S1.18) is the latest known balance (a file's balance column, a confirmed figure, or the dated starting balance; on one date the person's word wins over a file, which wins over a guess) plus the transactions dated after it, or `unknown` so the screen can offer to enter one. It reads the account's history through a narrow `AccountActivity` shape that the import plan will fill, so until then only the starting balance or `unknown` is reachable. The account detail (S1.17) collects it with the covered-through date, type and household settings (null when it has none), `pickableAccounts` leaves archived accounts out of pickers, and `snapshotAccountSettings` copies every household account's analysis settings so a month can freeze them when it closes, out of reach of later edits to the live account.

_Templates and copying (Setup and accounts milestone 4)._ The two starter category sets (Simple, Detailed household; every Detailed main category has subcategories) are bundled data in `packages/core/src/modules/household/`, and `instantiateTemplate` gives them fresh ids, Income keeping its fixed one. `applyTemplate` is a command like any other: it replaces the whole category set with a given list, checked for empty names, repeated ids, a third level and a missing Income, and refused with `categoryInUse` once anything refers to a category. That is read from the model (`categoriesInUse`), not passed in by the caller: nothing in the model refers to a category yet, so it finds none today, and the plans that add transactions and rules extend it without touching the commands or their callers. Setup lets the person switch categories off or edit them before applying; what is switched off is simply left out of the list, and later edits use the add, rename and remove commands. Copy from an existing file reads the other file through `decodeFolio` and keeps only its categories, with fresh ids, so its accounts, transactions and months never come across and a damaged or newer file fails as it does everywhere else. Rules are not copied yet: they have no schema until the categorization plan.

## AD-5. Undo replays month-tagged change sets

_Context._ Undo must survive saving (H1.7), must never alter a locked month (H1.8), and close is not undoable (M1.14). Example to support: Jan, Feb and Mar are open; you work in Feb, close Jan, then work in Feb again. Undo must walk back through all of the Feb work.

_Decision._ Each undo entry is a change set whose parts are tagged with the month they belong to, or "global" for accounts, rules and categories. Undo applies the inverse of each part.

- Closing a month removes that month's parts from every entry and keeps the rest. Undo then walks back through other months' work as normal.
- A rule change is a global part (the rule definition) plus per-month parts (recategorizations). After January closes, undoing it reverts the rule and February's recategorizations; January keeps its frozen values.
- An import that covered January and February, undone after January closed, removes only February's rows. This relaxes I1.15's "one step" (recorded in the PRD).
- The one case that stops undo: a part that cannot be split by month, such as confirming a transfer pair between a January and a February line. Its entry is dropped and undo stops there with a message naming the locked month.
- Reopening a month does not bring back its removed parts. Reopen itself is not undoable.

_Consequences._ Undo is command-and-inverse, not whole-model snapshots. The same change sets drive dirty tracking, lookup indexes and the audit log.

## AD-6. Transactions have lines

_Decision._ A transaction is the bank's row: date, description, amount, account and source fingerprint. It has one or more lines, each with an amount, a category and how that category was set (rule id, manual or none). Lines always sum to the transaction amount. An unsplit transaction has one line; in the UI it is a normal row, and a split transaction is a row that expands. Categories, treatments and reporting work on lines only.

_Consequences._ Splits need no special handling in rules, classification or reporting (C1.13, A1.11).

## AD-7. Money, dates and ids have their own types

_Decision._

- `Money` is a branded `number` holding a whole count of cents. All arithmetic goes through checked helpers that throw when a result is not a safe integer, so precision is never silently lost. The range is about ±$90 trillion (2^53 cents), far beyond any household. `bigint` was rejected: it is slower, has no JSON form without a custom codec, and the extra range is not needed. A lint rule and review forbid floating-point arithmetic on money, and amounts are parsed from decimal strings into cents without going through a float.
- Transaction dates are a branded `LocalDate` string (`YYYY-MM-DD`); months are a branded `YearMonth` string (`YYYY-MM`). JavaScript's `Date` is not used in the domain, because of time-zone and daylight-saving pitfalls.
- Time comes from an injected `Clock`, so coverage and "current month" logic is testable.
- Every entity has a UUID id from `crypto.randomUUID()`, so copying from another file and merging never collide.

_What "branded" means._ TypeScript checks types only at compile time, and a plain `number` carries no meaning, so a count of cents, a dollar amount and a row index look identical to the compiler. A brand is a label that exists only at compile time, attached to an ordinary value: `type Cents = number & { readonly __brand: 'Cents' }`. At runtime a `Cents` is just a number and costs nothing extra, but the compiler treats it as a different type from `number` and from every other brand, so it refuses to pass a bare `number` where `Cents` is expected, or to add `Cents` to a `Dollars`. The only way to create one is through a function that checks its input (for example `cents(250)`, which rejects fractions and unsafe integers), so every `Money` in the program has been validated. The nearest idea in C# is a small `readonly struct Money`, except a brand has no runtime cost. `LocalDate`, `YearMonth` and ids are branded strings in the same way.

_Consequences._ If fractions of a cent are ever needed, only the `Money` helpers change. CSV amounts with more than two decimals need a defined rule at import (open; settled in the import plan).

## AD-8. Import is a pipeline of pure stages

_Decision._ Import runs these stages in order:

1. Read the CSV.
2. Detect the provider from the headers.
3. Map columns and the sign of amounts.
4. Drop pending rows.
5. Check that the account's provider matches the file's (I1.25).
6. Stage the rows: duplicates, locked-month rows, coverage gap, rules, suspicious flags, transfer suggestions.
7. Produce an `ImportDraft`.

The preview shows the draft; confirming applies it as one command and saves under the minimum-gap rule (H1.6.4). Provider profiles are data, and the built-in ones ship as bundled data files. Each imported row keeps a source fingerprint (file hash, row number, raw text) for duplicate detection and auditing.

_Consequences._ The preview is the real import run as a dry run, so they cannot disagree. Each stage is testable with CSV fixtures.

## AD-9. Rules run in a computed order

_Decision._ The engine builds its evaluation order in memory from the rules and the C1.7 precedence: more conditions first, then provider rules before shared rules, then manual priority for remaining ties only. Nobody maintains the ordered list. Patterns are regular expressions. JavaScript's built-in `RegExp` has no match timeout and can backtrack catastrophically, so user-written patterns run on a linear-time engine (RE2 compiled to WebAssembly) or in a time-limited worker, and the choice is made at implementation. Rule-impact previews (C1.8, C1.9) are the same engine run as a dry run over open months.

To keep a large rule set manageable, the Rules screen groups rules by category and provider profile, has search, shows each rule's match count and last match, flags rules with no matches in 12 months, and detects shadowed rules (rules that can never win).

_Consequences._ Performance is not a concern at household scale (thousands of rules against thousands of rows is well under a second).
