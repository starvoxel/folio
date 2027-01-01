---
section: '05.06'
title: 'Statement import'
lifecycle: published
tags: [structure, import, household]
key_files:
  - packages/core/src/modules/household/import/read-statement.ts
  - packages/core/src/modules/household/import/stage-import.ts
  - packages/core/src/modules/household/import/confirm-import.ts
  - packages/core/src/modules/household/import/provider-profile.ts
  - packages/core/src/modules/household/import/detect-provider.ts
  - packages/core/src/modules/household/import/pending-match.ts
  - packages/core/src/modules/household/import/missing-pending.ts
  - packages/core/src/modules/household/import/suspicious-checks.ts
  - packages/core/src/modules/household/import/import-limits.ts
  - packages/renderer/src/modules/household/import/import-flow.ts
  - packages/renderer/src/modules/household/import/import-dialog.tsx
  - packages/renderer/src/modules/household/import/import-queue.ts
  - packages/core/src/modules/household/import/text-decoding.ts
  - packages/core/src/modules/household/import/csv-reader.ts
  - packages/core/src/modules/household/import/column-mapping.ts
  - packages/core/src/modules/household/import/bundled-profiles.ts
  - packages/core/src/modules/household/import/import-account.ts
  - packages/renderer/src/modules/household/import/mapping-step.ts
  - packages/renderer/src/modules/household/import/drop-outcome.ts
---

> From CSV bytes to one command that adds a statement. Why it is a pipeline is [AD-8: Import is a pipeline of pure stages](09_01_core_model_and_rules.md#ad-8-import-is-a-pipeline-of-pure-stages).

## Stages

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

## Staging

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

## Accounts

The dialog suggests the account last imported into with the file's provider (I1.6). An account with no provider takes the file's on confirm. A provider typed by hand matches a profile by id or name, ignoring case and spacing; one that matches none is refused (I1.25). Copying and editing a built-in profile does not cut off its accounts: they keep importing while the original still fits, and saving the copy can move them to it.

## Confirming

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

- a later version of each pending transaction that a row replaces ([Pending transactions](05_07_household_records.md#pending-transactions));
- the removal of each missing pending transaction, and today as the last-listed date of those the file still has;
- a transaction for each other included row, with the category its rule suggested, the bank's own category for the merchant when the profile names its column, its suspicious codes and a source fingerprint (file hash, line, raw text) for auditing;
- one known balance per open month from the file's balance column (I1.17): the closing one of the latest day that has any. A day whose closing row cannot be told gives none;
- the account's provider and, when its starting balance has no date, that date ([Balances](09_03_shared_records_and_household.md#balances-and-the-starting-balance)).

Transactions and balances are tagged with their months, so undo can leave out a closed one (AD-5).

## The dialog

Every entry point opens the same dialog: Import CSV, a drop on the window, an account's Import button (S1.21) and setup's last step (S1.8). One file goes through it like this:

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
