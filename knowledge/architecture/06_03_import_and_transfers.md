---
section: '06.03'
title: 'Import a statement and match transfers'
lifecycle: published
tags: [runtime, import, household]
key_files:
  - packages/renderer/src/modules/household/import/import-dialog.tsx
  - packages/renderer/src/modules/household/import/import-flow.ts
  - packages/renderer/src/modules/household/import/import-launcher.tsx
  - packages/renderer/src/modules/household/import/import-queue.ts
  - packages/renderer/src/modules/household/import/mapping-step.ts
  - packages/renderer/src/modules/household/import/drop-outcome.ts
  - packages/core/src/modules/household/import/confirm-import.ts
  - packages/renderer/src/modules/household/transfers/transfers-content.tsx
  - packages/renderer/src/modules/household/transactions-page.tsx
  - packages/renderer/src/modules/household/transfer-matching.ts
---

> What the person and the app do to import a statement and to decide a transfer. The stages behind the preview are [05.06 Statement import](05_06_import.md).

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

## Deciding a transfer

```mermaid
sequenceDiagram
  actor person as Person
  participant view as Transfers view
  participant search as Transfer search
  participant document as Budget document
  view->>search: the budget
  search-->>view: suggested pairs
  person->>view: confirm, dismiss, unpair, pair by hand,<br/>mark or unmark
  view->>document: dispatch the command
  alt refused
    document-->>view: failure, such as a locked month
  else applied
    document-->>view: new model
    view->>search: search again
  end
```

The states a line moves through are in [05.07 Household records and rules](05_07_household_records.md#transfers).
