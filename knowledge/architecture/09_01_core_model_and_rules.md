---
section: '09.01'
title: 'Core model and rules'
lifecycle: published
tags: [decisions, domain]
key_files:
  - packages/core/src/domain/money.ts
  - packages/core/src/domain/clock.ts
  - packages/core/src/modules/household/import/text-decoding.ts
  - packages/core/src/modules/household/import/csv-reader.ts
  - packages/core/src/modules/household/import/name-list.ts
  - packages/core/src/modules/household/import/provider-profile.ts
  - packages/core/src/modules/household/import/detect-provider.ts
  - packages/core/src/modules/household/import/read-statement.ts
  - packages/core/src/modules/household/import/column-mapping.ts
  - packages/core/src/modules/household/import/amount-parsing.ts
  - packages/core/src/modules/household/import/date-parsing.ts
  - packages/core/src/modules/household/import/header-matching.ts
  - packages/core/src/modules/household/import/bundled-profiles.ts
  - packages/core/src/modules/household/import/profile-table.ts
  - packages/core/src/modules/household/import/profile-files.ts
  - packages/core/src/modules/household/import/stage-import.ts
  - packages/core/src/modules/household/import/missing-pending.ts
  - packages/core/src/modules/household/import/pending-match.ts
  - packages/core/src/modules/household/import/import-file.ts
  - packages/core/src/modules/household/import/import-account.ts
  - packages/core/src/modules/household/import/suspicious-checks.ts
  - packages/core/src/modules/household/import/merchant-key.ts
  - packages/core/src/modules/household/rules/rule.ts
  - packages/core/src/modules/household/rules/rule-schema.ts
  - packages/core/src/modules/household/rules/rule-order.ts
  - packages/core/src/modules/household/rules/rule-engine.ts
  - packages/core/src/modules/household/rules/pattern.ts
  - packages/core/src/modules/household/rules/rule-commands.ts
  - packages/core/src/modules/household/rules/rule-impact.ts
  - packages/core/src/modules/household/rules/remove-rules.ts
  - packages/core/src/modules/household/import/import-seams.ts
  - packages/core/src/modules/household/import/import-limits.ts
  - packages/core/src/modules/household/match-transfers.ts
  - packages/core/src/modules/household/import/confirm-import.ts
  - packages/renderer/src/modules/household/import/import-flow.ts
  - packages/renderer/src/modules/household/import/import-dialog.tsx
  - packages/renderer/src/modules/household/import/mapping-step.ts
  - packages/renderer/src/modules/household/import/drop-outcome.ts
  - packages/renderer/src/modules/household/import/import-launcher.tsx
  - packages/renderer/src/modules/household/import/import-queue.ts
  - packages/renderer/src/modules/household/import/import-step.tsx
  - packages/renderer/src/modules/household/import/rules-run.ts
  - packages/renderer/src/modules/household/rule-text.ts
  - packages/renderer/src/modules/household/import/account-transactions.tsx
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

_Decision._ A transaction is the bank's row. It has one or more lines, each with an amount, a category and how that category was set (by which rule, by hand or not at all), and the lines always sum to the transaction's amount. An unsplit transaction has one line; in the UI it is a normal row, and a split one is a row that expands. Categories, treatments and reporting work on lines only. A transaction the bank has not posted yet is marked pending; [Pending transactions](09_03_shared_records_and_household.md#pending-transactions) says what that changes. [Records](09_03_shared_records_and_household.md#records) draws them.

_Consequences._ Splits need no special handling in rules, classification or reporting (C1.13, A1.11).

## AD-8. Import is a pipeline of pure stages

_Decision._ A file goes through pure stages to an `ImportDraft`. The preview shows the draft, and confirming applies that same draft as one command, so the two cannot disagree.

```mermaid
flowchart TD
  bytes["CSV bytes"] --> decode["Decode and<br/>split into rows"]
  decode --> detect{"One provider<br/>profile clearly fits?"}
  detect -->|yes| read["Read dates and amounts,<br/>mark pending rows"]
  detect -->|none| match["The person says what<br/>each column is (I1.4)"]
  match --> read
  read --> account{"Is the file from the<br/>account's provider?"}
  account -->|"yes, or it has none"| settle["Match rows with pending<br/>transactions (I1.26)"]
  settle --> flag["Flag duplicates,<br/>locked months, gaps<br/>and suspicious rows"]
  flag --> rules["Run the rules to<br/>suggest categories"]
  rules --> suggest["Suggest transfers"]
  suggest --> draft["ImportDraft"]
  decode -->|"too large, or not a CSV"| refused["Refused,<br/>nothing added"]
  detect -->|several| refused
  read -->|"any unreadable<br/>posted row"| refused
  account -->|"no (I1.25)"| refused
```

_Reading._

- A file may be at most 20 MB and 50,000 rows. Text is UTF-8, else Windows-1252.
- Provider profiles are data: bundled JSON files, whose format and how to add one are in the [profiles README](../../packages/core/src/modules/household/import/profiles/README.md), and the household's own, whose ids start with `own-`.
- A profile must win by a margin. The household's own copy beats the built-in one it came from. Built-in ones are found by folder at build time, so a new bank is a data file and no code.
- When no profile fits, the person matches the columns, which makes a profile of the household's own (I1.4). A file with other lines above rows whose columns have no names is refused, since one of those lines may be a transaction.
- A pending row's balance is not read, because the bank's balance leaves it out. One whose date or amount is missing is left out and counted (I1.9).
- Any other unreadable row fails the whole file. The failure names the row and column, never the cell.

_Staging._

- **Duplicate:** an earlier transaction of the account has the same date, amount and description (ignoring case and extra spaces). It is skipped unless the person keeps it (I1.8). Identical rows within one file are kept. A pending row is also a duplicate when it surely matches (below) a posted transaction no other row accounts for, so importing an older file again adds nothing.
- **Match:** a row that may be the later version of a pending transaction of the account: same sign, dates within the household's window (10 days by default), and the same amount or description. Matching is one to one and always gives the same answer. The preview names the transaction and lets the person choose:

  | Match                                                     | Its month | Starts as                                                                                              |
  | --------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------ |
  | Sure: same amount and description, no other date as close | Open      | Replacing it                                                                                           |
  | Possible: anything less                                   | Open      | Added beside it                                                                                        |
  | Either                                                    | Locked    | Skipped, since the closed month already counts it; for a possible match a warning recommends reopening |

  When only the other side of the pending transaction's transfer is in a locked month, a row with a new amount is added beside it, with a warning, because the pair cannot change.

- **Missing:** a pending transaction of the account that no row lists or, short of a sure match with another one, may be a later version of. Confirming removes it unless the person unticks it (I1.28), when the last import that listed it was more than the clearing time ago (5 days by default; it can be turned off). It stays when its absence proves nothing: the file does not reach its date, has a pending row that could not be read, or ends before the account's posted data does. One that a closed month holds, itself or through a decided transfer (a dismissed one too), stays too. Staging takes today's date as input, so it stays pure.
- **Locked month:** the row is listed and can never be included (I1.11).
- **Coverage gap:** the file's posted rows start more than a day after the account's last posted transaction.
- **Suspicious:** a new merchant with a large charge, repeated charges, a charge far above the merchant's median, or a foreign currency. The first and third compare with history, so they stay silent until there is some.
- **Categories:** the rules (AD-9) run on every listed row at once, and the preview names the rule behind each category. A run that fails suggests nothing, so the import still works.
- **Transfers:** the search covers the rows that will be added together with the budget's undecided lines, and runs again when a row is kept or skipped. When the other side is in a locked month, the preview names it and recommends reopening (T1.12).

_Accounts._ The dialog suggests the account last imported into with the file's provider (I1.6). An account with no provider takes the file's on confirm. A provider typed by hand matches a profile by id or name, ignoring case and spacing; one that matches none is refused (I1.25). Copying and editing a built-in profile does not cut off its accounts: they keep importing while the original still fits, and saving the copy can move them to it.

_Confirming._

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-361px, 21px); } .sectionTitle { transform: translate(-336px, -15px); } .messageText:nth-of-type(9) { transform: translate(-51px, 0); } .messageText:nth-of-type(10) { transform: translate(-52px, 0); } .messageText:nth-of-type(11) { transform: translate(-15px, 0); } .messageText:nth-of-type(12) { transform: translate(50px, 0); }"}}%%
sequenceDiagram
  actor person as Person
  participant dialog as Import dialog
  participant core as Import stages
  participant document as Budget document
  participant saves as Save coordinator
  person->>dialog: Choose or drop files
  dialog->>core: Read the file
  core-->>dialog: Profile and rows
  dialog->>core: Stage against the account
  core-->>dialog: ImportDraft
  person->>dialog: Check the preview, press Import
  dialog->>core: Build confirmImport from the draft
  core-->>dialog: Command
  dialog->>document: Dispatch the command
  alt refused
    document-->>dialog: Failure, preview stays
  else applied
    document-->>dialog: New model
    dialog->>saves: Request a save (H1.6.4)
  end
```

A profile made by matching columns is saved by a command of its own just before, so undoing the import, or a refusal of it, keeps the profile.

The one command makes these changes:

- a later version of each pending transaction that a row replaces ([Pending transactions](09_03_shared_records_and_household.md#pending-transactions));
- the removal of each missing pending transaction, and today as the last-listed date of those the file still has;
- a transaction for each other included row, with the category its rule suggested, the bank's own category for the merchant when the profile names its column, its suspicious codes and a source fingerprint (file hash, line, raw text) for auditing;
- one known balance per open month from the file's balance column (I1.17): the closing one of the latest day that has any. A day whose closing row cannot be told gives none;
- the account's provider and, when its starting balance has no date, that date ([Balances](09_03_shared_records_and_household.md#balances-and-the-starting-balance)).

Transactions and balances are tagged with their months, so undo can leave out a closed one (AD-5).

_The dialog._ Every entry point opens the same dialog: Import CSV, a drop on the window, an account's Import button (S1.21) and setup's last step (S1.8). One file goes through it like this:

```mermaid
flowchart TD
  open(["Dialog opens"]) --> with{"Opened with<br/>files?"}
  with -->|no| choose["Choose a file"]
  with -->|yes| read["Read the file"]
  choose --> read
  read --> could{"Could it<br/>be read?"}
  could -->|"no, says why"| choose
  could -->|yes| fits{"Does a profile<br/>fit?"}
  fits -->|no| match["Match the columns"]
  fits -->|yes| preview["Check the preview,<br/>press Import"]
  match --> preview
  preview --> accepted{"Import<br/>accepted?"}
  accepted -->|"no, says why"| preview
  accepted -->|yes| done(["Done"])
```

- Back returns from the preview to the matched columns, or to choosing when a profile fitted, and from the columns to choosing.
- A wrong answer or an unreadable row stays on the columns. A change of account or rows stays on the preview.
- Closing before Import changes nothing. The current step stays in the dialog, never in the app state, because the rows are household data.

With several files, that flow runs once per file:

```mermaid
flowchart LR
  files["Files chosen<br/>or dropped"] --> queue["Queue"]
  queue --> one["One file,<br/>as above"]
  one --> more{"More files<br/>waiting?"}
  more -->|"yes, Next file"| one
  more -->|no| close(["Close"])
```

Next file is also offered when a file could not be read, which skips it. Files added while one is being checked join the end of the queue. While files are dragged over the window, an overlay says whether a drop will import them.

_Consequences._ Each stage is testable with CSV fixtures.

## AD-9. Rules run in a computed order

_Decision._ The engine sorts the rules itself, so nobody maintains an ordered list (C1.7): more conditions first, then provider rules before shared ones, then manual priority for the ties left. The rule id settles any last tie, so the order never depends on how rules are listed.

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

_Patterns._ User-written patterns run on re2js, a linear-time RE2 in plain JavaScript, because `RegExp` can backtrack catastrophically and has no timeout. Rejected: RE2 as WebAssembly, which needs a content security policy exception and loads asynchronously, and a time-limited worker, which makes every match asynchronous. RE2 has no backreferences or lookarounds, so a pattern with one is refused. re2js has one maintainer; it sits behind one function, so it can be replaced.

Limits bound the work of a match, so no timer is needed: 200 characters and 500 compiled steps for a pattern, 500 characters for a description. A rule whose pattern meets a longer description is passed over and reported. A pattern from a file that the engine refuses never matches and is reported, so it cannot stop the budget opening.

_Logging._ The core does not log. The caller logs what a run returns ([the log](09_07_host_interface.md)), never a pattern or a description.

_Status._ The engine, the commands, the preview of a change and the run on imports are built. The Rules screen comes with the [categorization plan](../../plans/categorization.md). The screen will group rules by category and provider profile, search them, show match counts and the last match, and flag rules unused for 12 months or shadowed (never able to win). The shadow check compares two rules at a time, so it can miss one but never names a rule that can win.

_Consequences._ 2,000 text rules on 2,000 lines take about 0.2 seconds. When all 2,000 are patterns and none matches, it takes one to three seconds, and an import holds the page for that long, since it runs the rules on the UI thread. A household has far fewer: 300 patterns on 1,000 rows take about 0.2 seconds.

## AD-3. One classification entry point, frozen at close

_Context._ Many requirements ask "how does this line count?" (T1.3 to T1.8, A1.7, A1.9, A1.12, I1.22, S1.14). Views that each filter on their own will disagree, which is the untrustworthy-totals problem the product exists to fix.

_Decision._ One classifier gives each line its treatment. It asks each owning area one question in a fixed order, and no area knows about another.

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

Closing a month will store every line's treatment with the month's totals and net-worth values. Locked months are then reported from stored data and open months classified live.

_Modules._ The classifier belongs to the household module. Between modules the same rule holds one level up: a module publishes read-only functions in one file, and another uses them only as optional dependencies, falling back to manual entry when the module is off. An architecture check refuses any other import between modules (AD-14).

_Status._ The classifier is built, but no view reads it yet. Closing is planned.

_Consequences._ Every view agrees because every number comes from one place. Locked months are safe even from classifier fixes in later versions, and changing account flags or merging categories after a close needs no special handling. Every money feature touches the classifier; if its order grows past a handful of steps, revisit how it scales.
