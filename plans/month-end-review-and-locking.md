# Plan: Month-end review and locking

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Approved           |
| Approved by | Jeremy, 2026-12-02 |
| Created     | 2026-11-28         |

## Goal

A household reviews a month's exceptions, writes a note, closes the month, and from then on its totals never change unless the month is deliberately reopened. This is area M of the [product requirements](../knowledge/product/month-end-review-close.md) and the primary success measure of the product. It turns on the lock guard of [AD-4](../knowledge/architecture/09_02_commands_and_undo.md#ad-4-every-change-is-a-command-checked-by-one-lock-guard) for the first time and freezes results through [AD-3](../knowledge/architecture/09_01_core_model_and_rules.md#ad-3-one-classification-entry-point-frozen-at-close).

## Scope

- In: the shared calendar's `months` part (state, note, history) and the household closed-months part, with the household `CloseParticipant` of the [modular file foundation](modular-file-foundation.md); the close checklist (pure); close, reopen and re-confirmation commands; month history; the household frozen results and totals; the review queue and full pass; the month note; the Overview page's status, checklist, notes and history cards; the Close page; the thresholds in the file.
- Out: totals, charts and the spending lists on Overview (A); net worth balances and entries (N; they are the net worth module's own close items, present only when that module is on, as M1.5 allows); undo and its history handling (H, which consumes the month tags; this plan only tests the month-removal rule on change-set objects, see milestone 3); backup rotation (H).

## Approach

Decisions are AD-3 (close stores each line's treatment and the month's totals), AD-4 (the lock guard reads locked months from the model), AD-5 (closing removes that month's parts from undo entries), AD-10 (close, reopen and re-confirm are audit entries), AD-12 and H1.6.2 (close and reopen save at once). Affected arc42 sections: 03, 04, 09.

1. _Month state is derived where it can be._ Open, ready to close and needing re-confirmation come from the checklist and flags; only closed, its notes and history are stored in the shared calendar, and its frozen results in the household module's own part (M1.12).
2. _The checklist is a pure function_ of the model and settings returning each item with `met`, `warn` or `blocked` and a reason string naming accounts and gaps (M1.5, M1.6, M1.15, M1.17). The Close page only renders it.
3. _Close freezes_ every line's treatment and the totals by calling the classifier once, writes them to the household module's closed-months part, keyed by month (the shared `months` part keeps only state, note and history, so every module closes the same month; see the [modular file foundation](modular-file-foundation.md)), tags the change set with the month and saves immediately. After that the month is reported from stored data, so a later fix to the classifier cannot change it (AD-3).
4. _Reopen is guarded and rare:_ in the month's overflow menu, with more than one confirmation, an explanation of what changes, and a required reason kept in the history (M1.9, M1.10). It is not undoable (M1.14), and reopening alone flags nothing.
5. _Re-confirmation:_ closing a reopened month with changed balances flags every later locked month; the flagged month shows Re-confirm and its net worth is not trusted until then (M1.11). The balance comparison goes through the net worth seam, so it is inert until N ships.
6. _The queue is a computed list_ of new merchants, uncategorized lines, unusually large amounts, undismissed suspicious flags and unresolved transfer suggestions, with thresholds in the file (M1.1). Resolving an item recomputes the list; an item sent back to categorizing returns when fixed (M1.3).
7. _The month tag on every part makes the lock guard real:_ import, rule changes and edits touching a locked month are refused by the guard (M1.7), proven by the existing stub tests becoming real ones.
8. _A second check backs up the lock guard (AD-4)._ The guard compares the locked months with the months a change set lists in `touchedMonths`, so a planner that leaves one out would change a closed month unnoticed. The domain types therefore refuse on their own to add, change or remove a line dated in a locked month, whatever the change set lists. A refusal here means a planner has a bug; the guard stays the check that people normally meet. Built in milestone 1.

## Milestones

Depends on: the [modular file foundation](modular-file-foundation.md) (the shared calendar and the close participant interface); [transfers and savings](transfers-and-savings.md) milestone 1 (the classifier) and milestone 3 (pair decisions); [categorization](categorization.md) milestones 2 and 4 (uncategorized list); [CSV import](csv-import.md) milestone 3 (coverage, suspicious flags); [setup and accounts](setup-and-accounts.md) milestone 3 (real save, for H1.6.2). Milestones 1 to 4 here are pure and start once the first three are done.

### 1. Month state and the real lock guard

- Does: the shared `months` part schema (state, note, history), the household closed-months part (frozen treatments and totals), the household `CloseParticipant` of the foundation plan (checklist items and `freeze`), `checkLocks` reading the calendar, and the second check in the domain types (Approach, point 8).
- Acceptance criteria: a command touching a locked month is refused whatever its source (import, rule save, edit); a file with locked months round-trips byte-identical; the second check refuses adding, changing or removing a line in a locked month even when the change set leaves that month out of `touchedMonths`, and the model stays unchanged (AD-4).
- Verified by: unit tests, including one with a deliberately incomplete `touchedMonths`, and the property test over generated change sets.

### 2. The checklist

- Does: the pure checklist with every item of M1.5, the coverage tolerance of M1.15 (warn within N days, block beyond), earlier months closed (M1.17), and archived-account handling (S1.14). Once [CSV import](csv-import.md) milestone 8 is built, also a warn-and-confirm item for the month's pending transactions, with their count.
- Acceptance criteria: each item has a met, a warn (where it exists) and a blocked case; an account archived during the month is excluded for that month; closing out of order is blocked and says why; net worth items appear only when the net worth module is on, and are absent otherwise.
- Verified by: unit tests on fixtures.

### 3. Close and its frozen results

- Does: the close command with immediate save, the stored treatments and totals, the audit entry, the history record, and the month-tagged parts that let undo drop a closed month's work. This plan tests the removal rule on change-set objects; the undo stack itself is built in the [app shell plan](app-shell-and-settings.md) milestone 1, which tests the stack-level case (other months' entries remain).
- Acceptance criteria: totals read after close equal totals read before it and after a re-open of the file (the primary measure); a classifier change after close does not change a closed month; removing a closed month's tagged parts from change-set objects leaves the other months' parts; close starts its save at once, ignoring the minimum gap, and because saves are asynchronous (H1.6.5) a failed save leaves the month closed in memory with the file marked unsaved and a non-blocking message, so quitting still prompts and the next save retries.
- Verified by: unit and property tests, and an integration test on a real temporary file.

### 4. Reopen, history and re-confirmation

- Does: reopen with its reason and history entry, the closed-again flagging of later months, Re-confirm and its history, coverage-gap confirmations and balance overrides as history entries (M1.13).
- Acceptance criteria: reopen needs a reason; reopening alone flags nothing; closing again with changed balances flags every later locked month; re-confirming records an entry; reopen is not offered on the main screen.
- Verified by: unit tests.

### 5. The review queue

- Does: the queue with its five groups and thresholds (the defaults in Decisions, adjustable in Settings), item actions, dismissing a suspicious flag or marking its transaction as fraud with a note (I1.22, with the commands import built), the full pass (M1.2), "Mark all as checked", and continue to close. A sixth group holds unresolved pending transactions, whose actions are the remove and keep commands of [CSV import](csv-import.md) milestone 8.
- Acceptance criteria: each group has a tripping and a non-tripping case; resolving removes an item and sending it back returns it when fixed; changing a threshold changes the next queue and no closed month; a dismissed flag leaves the queue; fraud cannot be marked without a note, and a marked transaction leaves the queue and the month's totals; the queue is operable by keyboard with accessible names.
- Verified by: unit tests, component tests, an end-to-end scenario.

### 6. Overview cards and the Close page

- Does: the status banner, checklist card, note editor, history with "Reopen month…" in the overflow menu, the Close page of numbered steps, and the "closed and locked" banner. The Overview page is created here; A adds its totals cards.
- Acceptance criteria: Close is disabled while a blocking item is unmet and says which; a warn item needs one confirmation; the note stays editable after close; every control has an accessible name; light and dark screenshots of open, ready, closed and needs-re-confirmation.
- Verified by: component tests, the integration run, and the end-to-end close and reopen scenario.

### 7. Records and documents

- Does: AD-3 and AD-5 updated as built, a decision record for the stored month shape, the design notes, the PRD assumptions closed where decided, arc42 `key_files`.
- Acceptance criteria: all checks and test kinds pass.
- Verified by: CI.

## Requirements

- Security: the `months` part is validated on read; frozen data in a file that fails its checksum is never trusted (AD-2).
- Privacy: the history stores reasons the person typed, so they stay in the file and never reach a log.
- Logging: close, reopen and re-confirm log the month and outcome at Info; a refused locked-month change logs the code at Info.
- Accessibility: the confirmation steps of reopen are focus-trapped and keyboard-operable.

## Risks

- A bug in close corrupts a month that is then trusted. Mitigation: close is atomic (one change set, its save started at once), frozen results are compared with a fresh classification in a test, and a backup exists from open (AD-12).
- The net worth seam is inert until N, so M1.11 cannot be proven end to end here. Mitigation: test it with a stub balance source; N repeats it with real balances.

## Decisions

Answered by Jeremy, 2026-11-28:

1. "Unusually large" reuses import's check (at least $500 and at least three times the account's median row); a new merchant has no earlier line in any month. One definition for import and review; both adjustable in Settings.
2. The full pass stores no flag: "Mark all as checked" only clears the session's list.
3. Dismissing a suspicious flag and marking fraud (I1.22) are part of the review queue, milestone 5 (Jeremy, 2026-12-31). The import plan had built only the commands.
