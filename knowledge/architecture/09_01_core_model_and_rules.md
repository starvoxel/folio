---
section: '09.01'
title: 'Core model and rules'
lifecycle: published
tags: [decisions, domain]
key_files:
  - packages/core/src/domain/money.ts
  - packages/core/src/domain/clock.ts
  - packages/core/src/modules/household/transaction.ts
  - packages/core/src/modules/household/import/stage-import.ts
  - packages/core/src/modules/household/rules/rule-order.ts
  - packages/core/src/modules/household/rules/pattern.ts
  - packages/core/src/modules/household/classify.ts
---

> Decisions AD-1, AD-7, AD-6, AD-8, AD-9, AD-3. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-1. The whole file lives in memory

_Context._ The PRD wants document behaviour: Save, Discard, an unsaved-changes indicator, autosave, and undo that survives saving (H1.6 to H1.7). Ten years of one household is roughly 30k transactions, a few MB.

_Decision._ Opening a file loads everything into an immutable in-memory model. Edits produce a new model; saving serializes all of it. File size and open time get a budget: two thresholds in one constants file, the first warning and the second failing, measured on a synthetic heavy household (for example 10 years at 6,000 transactions a year). The thresholds are not set yet.

_Consequences._ No database session has to stay consistent with the UI, and Discard is "drop the model". Memory and open time grow with history, which the budget watches.

## AD-7. Money, dates and ids have their own types

_Decision._

| Value       | Type                              | Rule                                                                                                                                                                                                |
| ----------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Money`     | Branded `number`, whole cents     | Helpers throw when a result is not a safe integer (about ±$90 trillion). Decimal text becomes cents without a float: lint bans `parseFloat` in the core, and review catches other float arithmetic. |
| `LocalDate` | Branded string, `YYYY-MM-DD`      | The domain never uses JavaScript's `Date`, because of its time-zone and daylight-saving pitfalls.                                                                                                   |
| `YearMonth` | Branded string, `YYYY-MM`         | As above.                                                                                                                                                                                           |
| Ids         | Branded UUID, `crypto.randomUUID` | Copying from another file and merging never collide.                                                                                                                                                |
| Now         | An injected `Clock`               | Coverage and "current month" logic can be tested.                                                                                                                                                   |

A brand is a label only the compiler sees: `type Cents = number & { readonly __brand: 'Cents' }`. The value stays a plain number at runtime, but the compiler refuses a bare `number` in its place, and the only way to make one is a function that checks its input. The nearest idea in C# is a small `readonly struct`, without the runtime cost.

`bigint` was rejected: it is slower, has no JSON form without a custom codec, and the extra range is not needed.

_Consequences._ If fractions of a cent are ever needed, only the `Money` helpers change. An import refuses an amount with more than two decimals.

## AD-6. Transactions have lines

_Decision._ A transaction is the bank's row. It has one or more lines, each with an amount, a category and how that category was set (by which rule, by hand or not at all), and the lines always sum to the transaction's amount. An unsplit transaction has one line; in the UI it is a normal row, and a split one is a row that expands. Categories, treatments and reporting work on lines only. A transaction the bank has not posted yet is marked pending; [Pending transactions](05_07_household_records.md#pending-transactions) says what that changes. [Records](09_03_shared_records_and_household.md#records) draws them.

_Consequences._ Splits need no special handling in rules, classification or reporting (C1.13, A1.11).

## AD-8. Import is a pipeline of pure stages

_Decision._ A file goes through pure stages to an `ImportDraft`. The preview shows the draft, and confirming applies that same draft as one command, so the two cannot disagree. The stages, their limits and the dialog are in [05.06 Statement import](05_06_import.md).

_Consequences._ Each stage is testable with CSV fixtures.

## AD-9. Rules run in a computed order

_Decision._ The engine sorts the rules itself, so nobody maintains an ordered list (C1.7): more conditions first, then provider rules before shared ones, then manual priority for the ties left. The rule id settles any last tie, so the order never depends on how rules are listed.

_Patterns._ User-written patterns run on re2js, a linear-time RE2 in plain JavaScript, because `RegExp` can backtrack catastrophically and has no timeout. Rejected: RE2 as WebAssembly, which needs a content security policy exception and loads asynchronously, and a time-limited worker, which makes every match asynchronous. RE2 has no backreferences or lookarounds, so a pattern with one is refused. re2js has one maintainer; it sits behind one function, so it can be replaced.

What a run does, what saving a rule changes and the limits on a match are in [05.07 Household records and rules](05_07_household_records.md#rules).

_Consequences._ 2,000 text rules on 2,000 lines take about 0.2 seconds. When all 2,000 are patterns and none matches, it takes one to three seconds, and an import holds the page for that long, since it runs the rules on the UI thread. A household has far fewer: 300 patterns on 1,000 rows take about 0.2 seconds.

## AD-3. One classification entry point, frozen at close

_Context._ Many requirements ask "how does this line count?" (T1.3 to T1.8, A1.7, A1.9, A1.12, I1.22, S1.14). Views that each filter on their own will disagree, which is the untrustworthy-totals problem the product exists to fix.

_Decision._ One classifier gives each line its treatment. It asks each owning area one question in a fixed order, and no area knows about another. [05.07 Household records and rules](05_07_household_records.md#classifying-a-line) draws the order.

Closing a month will store every line's treatment with the month's totals and net-worth values. Locked months are then reported from stored data and open months classified live.

_Modules._ The classifier belongs to the household module. Between modules the same rule holds one level up: a module publishes read-only functions in one file, and another uses them only as optional dependencies, falling back to manual entry when the module is off. An architecture check refuses any other import between modules (AD-14).

_Status._ The classifier is built, but no view reads it yet. Closing is planned.

_Consequences._ Every view agrees because every number comes from one place. Locked months are safe even from classifier fixes in later versions, and changing account flags or merging categories after a close needs no special handling. Every money feature touches the classifier; if its order grows past a handful of steps, revisit how it scales.
