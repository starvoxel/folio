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
  - packages/core/src/modules/household/import/import-file.ts
  - packages/core/src/modules/household/import/import-account.ts
  - packages/core/src/modules/household/import/suspicious-checks.ts
  - packages/core/src/modules/household/import/merchant-key.ts
  - packages/core/src/modules/household/rules/rule.ts
  - packages/core/src/modules/household/rules/rule-schema.ts
  - packages/core/src/modules/household/rules/rule-order.ts
  - packages/core/src/modules/household/rules/rule-engine.ts
  - packages/core/src/modules/household/rules/pattern.ts
  - packages/core/src/modules/household/import/import-seams.ts
  - packages/core/src/modules/household/match-transfers.ts
  - packages/core/src/modules/household/import/confirm-import.ts
  - packages/renderer/src/modules/household/import/import-flow.ts
  - packages/renderer/src/modules/household/import/mapping-step.ts
  - packages/renderer/src/modules/household/import/drop-outcome.ts
  - packages/renderer/src/modules/household/import/import-launcher.tsx
  - packages/renderer/src/modules/household/import/import-queue.ts
  - packages/renderer/src/modules/household/import/import-step.tsx
  - packages/renderer/src/modules/household/import/account-transactions.tsx
  - packages/core/src/modules/household/classify.ts
---

> Decisions AD-1, AD-7, AD-6, AD-8, AD-9, AD-3. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-1. The whole file lives in memory

_Context._ The PRD wants document behaviour: Save, Discard, an unsaved-changes indicator, autosave on an interval, and undo that survives saving (H1.6 to H1.7). Ten years of one household is roughly 30k transactions, a few MB.

_Decision._ Opening a file loads everything into an immutable in-memory model. Edits change the model; saving serializes all of it. File size and open time get a budget: two thresholds kept in one constants file, where crossing the first warns and crossing the second fails. They are measured against a synthetic heavy household (for example 10 years at 6,000 transactions a year with splits, rules, notes and audit entries). How and where that measurement runs belongs to the separate performance-testing initiative, which may not use the regular test setup. The same thresholds can drive an in-app warning later.

_Consequences._ No database session to keep consistent with the UI; Discard is "drop the model". Memory and open time grow with history, which the size and open-time budget watches.

## AD-7. Money, dates and ids have their own types

_Decision._

- `Money` is a branded `number` holding a whole count of cents. All arithmetic goes through checked helpers that throw when a result is not a safe integer, so precision is never silently lost. The range is about ±$90 trillion (2^53 cents), far beyond any household. `bigint` was rejected: it is slower, has no JSON form without a custom codec, and the extra range is not needed. A lint rule and review forbid floating-point arithmetic on money, and amounts are parsed from decimal strings into cents without going through a float.
- Transaction dates are a branded `LocalDate` string (`YYYY-MM-DD`); months are a branded `YearMonth` string (`YYYY-MM`). JavaScript's `Date` is not used in the domain, because of time-zone and daylight-saving pitfalls.
- Time comes from an injected `Clock`, so coverage and "current month" logic is testable.
- Every entity has a UUID id from `crypto.randomUUID()`, so copying from another file and merging never collide.

_What "branded" means._ TypeScript checks types only at compile time, and a plain `number` carries no meaning, so a count of cents, a dollar amount and a row index look identical to the compiler. A brand is a label that exists only at compile time, attached to an ordinary value: `type Cents = number & { readonly __brand: 'Cents' }`. At runtime a `Cents` is just a number and costs nothing extra, but the compiler treats it as a different type from `number` and from every other brand, so it refuses to pass a bare `number` where `Cents` is expected, or to add `Cents` to a `Dollars`. The only way to create one is through a function that checks its input (for example `cents(250)`, which rejects fractions and unsafe integers), so every `Money` in the program has been validated. The nearest idea in C# is a small `readonly struct Money`, except a brand has no runtime cost. `LocalDate`, `YearMonth` and ids are branded strings in the same way.

_Consequences._ If fractions of a cent are ever needed, only the `Money` helpers change. CSV amounts with more than two decimals need a defined rule at import (open; settled in the import plan).

## AD-6. Transactions have lines

_Decision._ A transaction is the bank's row: date, description, amount, account and source fingerprint. It has one or more lines, each with an amount, a category and how that category was set (rule id, manual or none). Lines always sum to the transaction amount. An unsplit transaction has one line; in the UI it is a normal row, and a split transaction is a row that expands. Categories, treatments and reporting work on lines only.

_Consequences._ Splits need no special handling in rules, classification or reporting (C1.13, A1.11).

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

Stages 1 to 3 live in `packages/core/src/modules/household/import/`. `decodeCsvBytes` refuses a file over 20 MB and decodes UTF-8 (with or without a byte-order mark), falling back to Windows-1252. `readCsv` splits the text without regular expressions (delimiter, quoting, a preamble before the header, at most 50,000 data rows). `providerProfileSchema` validates bundled and saved profiles alike. The bundled ones are every JSON file in `import/profiles/`, gathered at build time by Vite's `import.meta.glob` (`npm run fixtures` runs without Vite, so `tests/support/vite-glob-for-tsx.ts` reads the folder for it) and checked by `loadProfileFiles` (which skips and reports a bad or duplicate file, for the folder of user profiles planned later), and that folder's README describes the format, so a new provider is a data file and no code. A profile's layout either names the headers to find or, for a file with no header row, names the columns itself (`profileTable`); a date is one cell in a format or a cell each for year, month and day. For a file no profile fits, `column-mapping.ts` lists its columns with sample cells and guesses whether the first line names them (a file with other lines above rows whose columns have no names is refused, since one of those lines may be a transaction); `ownProfile` makes a profile from what the person says each is (I1.4). `detectProvider` scores each profile on its headers, their order, whether the first dates read and its marker (a profile without a header needs the exact column count and readable dates), and picks the best only by a margin. The household's own profile wins over others that close, and over the built-in one it copies whichever fits better, since a copy is there to replace it; two of its own that close still need a mapping, and the failure says that more than one fits. `profilesOf` lists the built-in profiles and the household's, whose ids start with `own-`. `readStatement` reads dates and amounts with money in positive, refuses an amount with more than two decimals, keeps each row's line and raw text and marks pending rows. Any unreadable row fails the whole file with an `ImportFailure` naming the row and column, never the cell.

Stages 4 to 7 are `stageImport`, one pure function from the read rows, the chosen account, the account's earlier transactions, the locked months and the thresholds to an `ImportDraft` or a refusal. It refuses a file whose profile is not the account's provider, then drops pending rows and counts them. A row is a duplicate when an earlier transaction of the same account has its date, amount and `merchantKey` (description case-folded, whitespace collapsed); identical rows within the file are kept. Rows in a month `lockedAmong` reports locked are listed and not included. The coverage is a gap when the file's first date is more than a day after the account's covered-through date. `flagSuspicious` runs the four checks (new merchant with a large charge, repeated charges, far above the merchant's median, foreign currency) against the account's earlier transactions and gives each row its codes; a staged duplicate never adds to a run of repeated charges, since its earlier copy already counts. The two checks that measure against history trip only when it exists: a new merchant's large charge needs earlier charges on the account, and the merchant norm needs `normMinRows` earlier charges from that merchant; repeated charges and foreign currency need none. It compares with `bigint`, counting a threshold multiple in hundredths, so a fraction such as 2.5 compares exactly and a multiple too large to count never trips. `thresholdProblems` names the thresholds out of range, for the command, the file's schema and the form alike. Rules and transfers join through `ImportSeams`; rules still use the empty `NULL_SEAMS`. `transfersSeam` (`match-transfers.ts`) searches the rows that will be added together with the budget's undecided lines, as they would be once imported, so a row's `transferSuggestion` is the pair the budget will suggest. It names the locked month when the other side is in one, and the preview then warns and recommends reopening it (T1.12). Nothing about a suggestion is stored. The draft also sums each month's added money in and out, and `includeRow` keeps or skips one row, counts its month again and repeats the transfer search over the rows now chosen, so the suggestions and that warning always follow the selection.

`readImportFile` runs stages 1 to 3 on a file's bytes and `stageForAccount` runs 4 to 7 against an account of the budget, so a caller needs no other stage. `importAccounts` lists the household's accounts that are not archived, each with the profile its provider names. A provider can be typed by hand, so it matches a profile by id or name, whatever the case and spacing. `suggestAccount` picks the account with the file's provider that was last imported into (I1.6): each import gives its account the next `importOrder`, a count kept with its household settings. An account with no provider takes the file's when the import is confirmed; one that names another provider is refused, also when no profile matches that name (I1.25). Naming a profile that ties with the chosen one, or that shares its origin (`copiedFrom`) and still fits the file, is not a mismatch: accounts of a built-in profile keep importing after the household copies and edits it, and take the copy. Once a bank changes its file so that the built-in profile no longer fits, `saveProviderProfile` moves its accounts to the copy when asked (`takesAccountsOf`), since a copy may as well be the start of another bank's profile. A renamed profile keeps the accounts that name it by hand, and no profile may take another's name or id.

Confirming is `confirmImportCommand`, a pure function from the draft, the file's SHA-256 and an id source to one `confirmImport` command: a `Transaction` (AD-6) for each row the draft includes, in file order, with one uncategorized line (or the rules seam's category, set by `rule`), its suspicious codes undismissed and its source fingerprint, plus the file's balance column as `imported` observations (I1.17). `knownBalancesOf` keeps one balance per month outside the locked ones: the closing balance of the month's latest day that has one. The closing row is the day's last row in an oldest-first file and its first in a newest-first one; when the file's first and last rows share a date, it is the one row no other row of the day follows by its balance, and a day where that cannot be told keeps none. The command's records are month-tagged parts, so undo after a month closes removes only the open months' rows (AD-5), and the lock guard refuses a row forced into a locked month. A balance the file already gave (same account, day and value) is not added again. The same command keeps the file's provider on the account and dates a starting balance that has no date ([Balances](09_03_shared_records_and_household.md#balances-and-the-starting-balance)). That date is tagged with the first row's month, so it leaves only with that row.

_The dialog._ `import-flow.ts` in the renderer is its state machine (choose a file, read it, match its columns when no profile fits, check the preview, done), as pure moves (the matching ones in `mapping-step.ts`); `ImportLauncher` runs it over the open budget. The step it is on stays in the dialog and never in the app state, because the rows are household data. Only its last move dispatches, so closing at any step before Import leaves the budget as it was. A profile made in the matching step waits until then too: Import saves it with one command and adds the rows with the next, so undoing the import, or a refusal of the second command, keeps the profile. The step reads the whole file before it lets the person go on, and shares its fields with the Settings editor (`profile-fields.tsx`). It tells the person when an account will take the file's provider, blocks a provider mismatch under the account field (I1.25), and lets a duplicate be kept but never a row in a closed month. `import-queue.ts` holds the files still waiting: several can be chosen or dropped, also while one is open, and each is checked and imported on its own. The dialog is the same from every entry: Import CSV, a drop on the window, an account's Import button (which preselects the account, S1.21) and setup's last step, which makes the budget first and then opens it (S1.8). While files are dragged over the window, a layer above everything (`DropOverlay`) says what a drop will do: import, or nothing because no budget is open or setup is (`drop-outcome.ts`). Each import asks for a save, timed by the minimum gap (H1.6.4).

_Consequences._ The preview is the real import run as a dry run, so they cannot disagree. Each stage is testable with CSV fixtures.

## AD-9. Rules run in a computed order

_Decision._ The engine builds its evaluation order in memory from the rules and the C1.7 precedence: more conditions first, then provider rules before shared rules, then manual priority for remaining ties only. Nobody maintains the ordered list. Patterns are regular expressions. JavaScript's built-in `RegExp` has no match timeout and can backtrack catastrophically, so user-written patterns run on re2js, a linear-time RE2 written in plain JavaScript (Jeremy, 2026-12-24). It was chosen over RE2 compiled to WebAssembly, which needs a content security policy exception and loads asynchronously, and over a time-limited worker, which makes every match asynchronous. RE2 has no backreferences or lookarounds, so a pattern using one is refused as invalid. Rule-impact previews (C1.8, C1.9) are the same engine run as a dry run over open months.

_As built._ The code is in `modules/household/rules/`. `compilePattern` is the only caller of re2js. A pattern is refused when it is empty, over 200 characters, not valid RE2 or over 500 compiled steps, and it does not run on a description over 500 characters; steps times characters bounds the work of a match, so no timer is needed. `createRuleEngine` orders the enabled rules, compiles each pattern once and evaluates lines without I/O, a clock or the model. The rule id settles a tie that priority leaves, so the order never depends on how rules are listed. A line categorized by hand is skipped (C1.11). A rule read from a file with a pattern the engine refuses never matches and is reported by id and code, so it cannot stop the budget opening; a rule passed over because the description is too long is reported by id. Core does not log: the caller logs those ids at Warn and the counts and timings at Debug, never the pattern or the description. `shadowedRules` compares conditions two rules at a time, so it can miss a shadowed rule but never names one that can win. Nothing calls the engine yet; commands, the import seam and the Rules screen are later milestones of the [categorization plan](../../plans/categorization.md).

To keep a large rule set manageable, the Rules screen will group rules by category and provider profile, have search, show each rule's match count and last match, flag rules with no matches in 12 months, and show shadowed rules (rules that can never win).

_Consequences._ Performance is not a concern at household scale. Rules that compare text run 2,000 rules on 2,000 lines in about 0.2 seconds; when all 2,000 are patterns and none matches, the worst case, it takes one to three seconds, so a run that large does not belong on the UI thread.

## AD-3. One classification entry point, frozen at close

_Context._ Many PRD requirements answer "how does this line count?" (T1.3 to T1.8, A1.7, A1.9, A1.12, I1.22, S1.14). If each view filters on its own, views will disagree, which is the untrustworthy-totals problem the product exists to fix.

_Decision._ A single classifier returns each line's treatment: `Income`, `Spending(category)`, `Savings`, `NeutralTransfer`, or `Excluded(reason)`. It asks each owning area a question, in a fixed order, without those areas knowing about each other:

1. Confirmed fraud? → `Excluded(fraud)` (FraudDetection)
2. The account's own line, and the account is excluded from analysis? → `Excluded(account)` (Accounts)
3. Confirmed transfer pair? → into an excluded account: savings or spending per that account's setting; into an investment (a net worth entry): always savings (T1.6); otherwise `NeutralTransfer` (TransferPairing)
4. Transfer out with no tracked destination? → savings or spending as marked (TransferPairing; PRD T1.13)
5. Category under Income? → `Income` (Categories)
6. Otherwise → `Spending(category)`; refunds are negative spending

Closing a month stores every line's treatment plus the month's totals and net-worth values. Locked months are reported from stored data; open months are classified live.

_Implementation._ `classify` in `packages/core/src/modules/household/classify.ts` runs the first five steps from one ordered list; a line none of them decides is spending. The owning areas answer through `ClassifierAreas`, so no area imports another. `classifyMonth` classifies every line dated in a month. Only money going into an excluded account takes that account's setting; money coming back out of one is a neutral transfer. Callers pass transfer pairing's answers in, which `transferAnswers` reads from the stored decisions. Closing does not exist yet.

_Modules._ The classifier is the household module's. Between modules the same rule holds one level up: a module publishes read-only functions in one file (household: month-end balances, average monthly spending, savings by period), and another module uses them only as optional dependencies, falling back to manual entry when the module is off. No module imports another's other files; an architecture check enforces it (AD-14).

_Consequences._ Every view agrees, because every view gets its numbers from the one classifier. Locked months are protected even against fixes to the classifier in later app versions, because their stored results no longer depend on code. Changing account flags or merging categories after a close needs no special handling. Every money feature touches the classifier. If its order grows past a handful of steps, revisit how it scales.
