# Plan: Net worth

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Approved           |
| Approved by | Jeremy, 2026-12-02 |
| Created     | 2026-11-28         |

## Goal

At each close the household confirms every account's balance and the value of its assets and debts, and the Net worth page shows how the total moved month over month, from locked months only. This is area N of the [product requirements](../knowledge/product/month-end-review-net-worth.md). It ships after the core views; its requirements are all "should".

## Scope

- In: month-end balance calculation from known balances; the net worth parts (entries, snapshots) in the module's own folder, and balances read from the shared observation record; free-form assets and debts (add, rename, switch type, archive); the Net worth step of the setup dialog (S1.10); balance confirmation and override at close; the net worth totals frozen with the month; re-confirmation flags (M1.11); the Net worth page with its chart.
- Out: the close checklist, close command and history themselves (the [month-end plan](month-end-review-and-locking.md), which this plan fills seams of); investment trades and dividends (ignored by design, N1.6); the chart library choice (AD-13).

## Approach

Decisions are AD-3 (stored results at close), AD-6 and AD-7 (cents, lines), AD-13 (a line or area chart is a new chart model), AD-10 (overrides are audit entries). Affected arc42 sections: 03, 04, 09.

1. _A balance is computed when transactions exist, and typed when they do not:_ with the household module on, the nearest known balance (a CSV balance column or a confirmed figure) plus or minus the transactions between (N1.1); with it off, the entered observations (source `entered`) are the whole answer, so net worth works alone. The function is pure and reads the shared observation records.
2. _Close stores the figures:_ each account's balance, each free-form value and the total go into the net worth module's own snapshot part, keyed by month, so the chart never shifts (N1.8); net worth is a `CloseParticipant` of the [modular file foundation](modular-file-foundation.md) and needs no household module. Overrides keep a note.
3. _All accounts count_, including those excluded from analysis, liabilities subtract (N1.3), and an account counts until the month it is archived (N1.12). Investments (RRSP, TFSA, RESP, other) are free-form entries of an investment kind, not accounts, valued by entering market value; trades and dividends are ignored (N1.6).
4. _Free-form entries default to the last value_ and are asked for once per close (N1.5); gone means archived, with past values kept (N1.10). A rename shows in every month; switching asset and debt changes locked months' net worth presentation but not their spending totals, an exception Jeremy accepted (Decisions).
5. _The M seams become real:_ the checklist items for closing balances and free-form values, and the re-confirmation comparison (M1.11), take their implementations from here.

## Milestones

Depends on: the [modular file foundation](modular-file-foundation.md) (observations and the module layout); [module boundaries](module-boundaries.md) milestones 7 to 9 (shared balance, private module data, module APIs); [month-end review](month-end-review-and-locking.md) milestones 2 to 4 (checklist, close, re-confirmation seam) and 6 (Close page); [CSV import](csv-import.md) milestone 3 (known balances); [reporting](reporting.md) milestone 2 (chart models). The plan ships after sections S, I, C, T, M, A and H of the [build order](../PLANS.md).

### 1. Balance calculation

- Does: the month-end balance from the shared balance function ([module boundaries](module-boundaries.md) milestone 7), not one of its own, the net worth total with assets and liabilities, and the archive rule.
- Acceptance criteria: a CSV balance and later transactions give the right balance; a confirmed figure replaces a CSV balance as the nearest known one; an account archived in a month is ignored in that month; a mortgage subtracts; excluded accounts count; with the household module off, the latest entered observation on or before the month end is the balance.
- Verified by: unit and property tests.

### 2. Free-form entries and the `networth` part

- Does: the part schema, add, rename, switch type and archive commands, value-per-month records defaulting to the last value.
- Acceptance criteria: an archived entry keeps its locked values and is not asked for again; a rename shows in locked months and changes no spending total; each command inverts exactly.
- Verified by: unit tests and a round trip through the file codec.

### 3. The Net worth setup step

- Depends on: [setup and accounts](setup-and-accounts.md) milestone 6 (the setup dialog, whose screens are a list of step definitions, each naming the module it belongs to).
- Does: a Net worth screen in the setup dialog, after the accounts screen, shown only while the Net worth module is on: add, edit and remove free-form entries (name, kind, asset or debt, current value) in a running list, using the add command of milestone 2. It is one more entry in the setup step list and records a `networth` setup step when finished, which adds `networth` to `SetupStep` and to the shared `settings` part schema. Each value is an `entered` observation dated the day setup finishes. Entries made here are the same records the Net worth page edits.
- Acceptance criteria: the screen is absent with the module off; Next works with no entries; a finished setup writes each entry and its value through the milestone 2 commands; closing the dialog on this screen keeps the entries already added (S1.11); each control has an accessible name and works with the keyboard; light and dark screenshots.
- Verified by: unit tests of the draft logic, component tests, and the setup end-to-end scenario extended.

### 4. Close integration

- Does: the checklist items, the command that writes each confirmed or overridden figure as a `confirmed` or `entered` observation (the only writer besides import), and the close step 4 (the table of figures with source, editable value and confirm, "Confirm all"), overrides with their notes, the frozen figures, and the re-confirmation comparison.
- Acceptance criteria: closing stores every figure and a later import never changes it; an override carries its note and a history entry; closing a reopened month with a changed balance flags every later locked month and its net worth is marked untrusted until re-confirmed; closing without valued entries is blocked and says which.
- Verified by: unit tests, an integration test on a real temporary file, and the end-to-end close scenario extended.

### 5. The Net worth page

- Does: the chart of locked months split into assets and liabilities with change since last month and since the start of the year, the breakdown at a chosen month, add, rename and archive in place.
- Acceptance criteria: only locked months appear; the bars start at a stated baseline; a table with the same figures sits beside the chart; assets and liabilities use the positive and negative families defined by the [reporting plan](reporting.md) (approach item 5), never colour alone; every control has an accessible name; light and dark screenshots.
- Verified by: component tests, the integration run, an end-to-end scenario.

### 6. Records and documents

- Does: AD-3 updated as built, the design notes, the PRD assumption on asset and debt switching closed, arc42 `key_files`.
- Acceptance criteria: all checks and test kinds pass.
- Verified by: CI.

## Requirements

- Privacy: balances and entry names stay in the file; logs carry counts only.
- Logging: balance overrides and re-confirmations at Info by month and outcome, no figures.
- Accessibility: the chart's table and legend follow AD-13; negative and positive are not distinguished by colour alone.

## Risks

- A wrong nearest-known balance gives a wrong net worth that is then frozen. Mitigation: close shows the source of every figure and requires confirmation.
- Retroactive type switching changes locked presentation. Accepted (Decisions).

## Decisions

Answered by Jeremy, 2026-11-28:

1. Switching a free-form entry between asset and debt changes locked months' net worth as the PRD writes it; it never changes a spending total. This exception to "locked months never change" is accepted.
2. The chart starts at the first locked month; earlier months are not charted.
3. Investments (RRSP, TFSA, RESP and other) are free-form net worth entries of an investment kind, not accounts (Jeremy, 2026-12-01). The setup plan's account types and the PRD's S1.3 and S1.4 were changed to match. When Investments arrives the entry kind is promoted to a shared record ([foundation](modular-file-foundation.md) decision 9).
4. A transfer's destination is referenced by id everywhere, and an investment entry is a valid destination; a transfer into an investment always counts as savings, with no setting. Where an investment is chosen by hand the UI shows the whole list of investments (Jeremy, 2026-12-02). PRD T1.6 and the [transfers plan](transfers-and-savings.md) were changed to match.
5. Setup has a Net worth step for free-form entries when the module is on (milestone 3); it lives in this plan, not the setup plan, so it ships with the records it writes (Jeremy, 2026-12-17, in review of PR #144). PRD S1.10 was changed to match.

## Open questions

None.
