# Plan: App shell and settings

| Field       | Value                                             |
| ----------- | ------------------------------------------------- |
| Status      | Approved; milestone 2 built, the rest not started |
| Approved by | Jeremy, 2026-12-02                                |
| Created     | 2026-11-28                                        |

## Goal

Folio behaves like a document editor: a start screen with the last file and its status, a navigation pane and command bar, autosave and manual save with a visible state, undo and redo that survive saving, a Settings page, and backups with a way back from a corrupt file. This is area H of the [product requirements](../knowledge/product/month-end-review-shell.md).

## Scope

- In: the start screen (H1.1 to H1.3); the navigation pane and command bar (H1.4, H1.5), where each module that is on contributes its own navigation items and a module that is off shows none ([modular file foundation](modular-file-foundation.md)); autosave, the minimum gap, async saves, manual save, the unsaved indicator, immediate saves and the close prompt (H1.6 to H1.6.5); undo and redo (H1.7, H1.8); the Settings page assembled from each plan's sections and the machine settings (H1.9); backup interval, retention and location settings and the Open-a-backup flow (H1.10, H1.11); the remaining menu entries (H1.14, H1.15).
- Out: the main-process save, lock, backup copy and menu code (done in [Electron foundations](electron-foundations.md) milestones 2 and 3); the automation hook (H1.17, AD-16, Electron foundations milestone 4); the content of the Overview, Reporting and Net worth pages; the sections of Settings other plans own (provider profiles and suspicious thresholds in CSV import, the transfer window in transfers, review thresholds in month-end), which this plan hosts but does not write.

## Approach

Decisions are AD-1 (the file is a document in memory, so Discard is "drop the model"), AD-5 (undo replays month-tagged change sets), AD-11 (file versus machine settings), AD-12 (backups, lock, change check), AD-21 (layouts by profile and width). Affected arc42 sections: 03, 04, 09.

1. _Undo is a stack of change sets_ the commands already produce. Undo applies each part's inverse; closing a month removes that month's parts from every entry (AD-5); an entry whose only parts are removed is dropped; the one unsplittable case (a pair across a closed and an open month) stops undo with a message naming the month. Saving never clears the stack (H1.7). Reopen and close are not undoable (M1.14).
2. _Dirty state and autosave are pure_: a function from (last saved version, current version, interval, minimum gap, last save time, now) to "save now", "wait" or "schedule at time T", tested with a fixed clock. A save that is due but falls inside the minimum gap since the last save is not dropped: it is scheduled for the moment the gap ends, and further requests before then join that one scheduled save, so many imports in a row become one save. Autosave and the save after a confirmed import honour the gap. Close and reopen of a month still save at once, and a manual save and the close prompt are never delayed (H1.6.2 and H1.6.4).
3. _Saving never blocks the person_ (H1.6.5). The model is immutable (AD-1), so a save takes the current version as a free snapshot, encodes it off the UI thread in a worker, and hands the bytes to `FileStore.save`, which is async in the main process. The person keeps editing, scrolling and importing throughout; edits made while a save runs leave the file dirty at a newer version and are picked up by the next save. One save runs at a time, and requests that arrive during one join a single follow-up. The indicator changes quietly (Saving, then Saved or Unsaved changes) with no modal, spinner over the page or lost focus; a failure appears as a non-blocking message bar and leaves the file dirty. This moves the encoding of saves off the renderer's main thread, which the [app scaffold plan](app-scaffold.md) left to the performance initiative; it applies to save only, not to open.
4. _Machine settings_ (theme, autosave interval, minimum gap between saves, auto-open, recent files, backup location and interval, where to save after opening a backup and whether to ask) stay in the machine settings reader; file settings (AD-11) are edited as commands so they are undoable and audited.
5. _The Settings page is a list of sections_ each owning plan registers; this plan adds Appearance, Saving and backups, and About, and the page's own shell. The sections keep their component tests in their own plans.
6. _A corrupt, missing or unreadable file_ shows the error and offers the newest backup; choosing one opens it as a new session (H1.11, building on the failure codes of the setup plan). Before the backup opens, a prompt asks where to save from then on: in the original's place, or to a new file. So every save, autosave included, has a file from the start.
   - The answer is a machine setting, preselected the next time; until there is one, "new file" is preselected. A checkbox at the bottom left, "Don't ask again", is off by default. When it is on, the prompt is skipped and the setting is used. Both are in Settings.
   - "New file" opens the system save dialog, also when the prompt is skipped, and writes the file before the budget opens.
   - "In the original's place" leaves the damaged file as it is until the first save. A missing original is created again there.
   - Cancelling the prompt or the save dialog returns to the error, opens nothing and changes no setting.
   - Today `openBackup` binds the session to the damaged file, so a save replaces it without asking.
7. _Backup policy_ replaces the interim of AD-12: a backup on open, then at an autosave that wrote changes when at least X minutes have passed since the last backup (default 15, a machine setting), the newest 20 kept (Decisions); the location stays a machine setting.

## Milestones

Depends on: [setup and accounts](setup-and-accounts.md) milestone 3 (`FileSession`); the [audit log plan](audit-log.md) milestone 1 (for milestone 1 here) and milestone 3 (for milestone 5 here); [month-end review](month-end-review-and-locking.md) milestone 3 (month-tagged close, for the undo rule) and, for milestone 3 here, milestone 5 (the items to review on the start screen). Milestones 1 and 2 are pure and need only the command seam, so they can start once the month tags exist. Milestone 3 also needs [module boundaries](module-boundaries.md) milestones 1 to 5.

### 1. Undo and redo

- Does: a month tag on the change part of an observation added or removed by hand, or removed with its account (today it is `global`, so a closed month would not leave the undo history, AD-5); the history stack, undo and redo of change sets through the [audit log](audit-log.md) write point, the month-removal rule, the stop-with-message case, and the toolbar and menu state (enabled or not, with the action's name).
- Acceptance criteria: the January, February, March example of AD-5 walks back through all February work after January closes; undo never changes a locked month, a balance entered by hand in it included; redo is cleared by a new edit; saving keeps the stack; an import is undone as one step except for rows in months closed since.
- Verified by: unit and property tests (apply then undo restores the model).

### 2. Save state, autosave and the close prompt

- Does: the dirty indicator, the autosave decision, manual save (menu and Ctrl or Cmd+S), the immediate saves, Save, Discard or Cancel on close, the changed-on-disk warning surfaced from AD-12, and the in-use lock warning.
- Acceptance criteria: saving a 30,000-transaction fixture household never blocks the UI thread for more than a stated time (proposed 50 ms per task, measured with the long-task API in an integration test); typing, scrolling and a command made during a save work and are in the next save, not lost or half-saved; a second request during a save produces one follow-up save; the indicator shows Saving and Saved without moving focus; a failed save shows the message bar and keeps the file dirty; closing the app during a save waits for it and then prompts only if newer changes exist; with a fixed clock, autosave fires exactly at the interval and only when dirty; closing with changes prompts; Discard drops the model; autosave never fires twice within the minimum gap; an import confirmed inside the gap leaves the file dirty and schedules one save for when the gap ends, and three imports inside it produce one save; a scheduled save is cancelled by a manual save and not repeated; a month close or reopen inside the gap saves at once; a refused save never leaves the indicator clean; a changed-on-disk file is not overwritten.
- Verified by: unit tests and integration tests on real temporary files.
- Status (2026-12-19): built. The save timing settings (autosave 5 minutes, gap 5 minutes, whole minutes from 1 to 60 and 0 to 60) are machine settings with no Settings control until milestone 4. Saves run through a save coordinator and encode in a module worker; the desktop app holds its close and quit while there are unsaved changes, so the page can save or prompt. The long-task check runs on the largest budget the model holds today, 60 accounts, in the built page (`tests/integration/saving.test.ts`); the 30,000-transaction run moved to [CSV import](csv-import.md) milestone 5, where imported transactions are saved. The month close and reopen save and the import save are built as save triggers and tested with a fixed clock; month-end review and CSV import call them when they land. The in-use lock warning is the open flow's, so it moves to milestone 3 with the start screen; nothing opens a file before then.

### 3. The start screen and the navigation

- Does: the start screen (last file, status tiles, recent files with lock state, Open another, New, and the in-use lock warning when a file is open elsewhere, moved from milestone 2), the option to open the last file at launch, the navigation pane and command bar wired to every page, the hamburger entries and their non-menu routes (H1.14, H1.15), the month picker, which opens on the oldest open month, and a "needs a newer Folio" note when a file holds a module's data from a newer version ([module boundaries](module-boundaries.md)).
- Acceptance criteria: the status tiles match the model (open month, items to review, accounts waiting, last month closed); recent files that no longer exist or are locked say so; a module that is off shows no navigation items and a module that is on shows its own; a file with a module from a newer version opens with that module hidden and the note shown; every page is reachable by keyboard; layouts follow the width classes (AD-21); light and dark screenshots; an end-to-end scenario opens each file of `npm run fixtures` and gets the result its definition states, the damaged ones included (from the [regression suite](regression-suite.md), milestone 4).
- Verified by: component tests, the integration matrix of profiles and widths, an end-to-end scenario.

### 4. The Settings page

- Does: the Settings page shell, a Modules section (switch a module on or off; switching Household on asks about each account of type Other, with "Decide later", per [module boundaries](module-boundaries.md) milestone 4), and the section registry (adopting the minimal ones from CSV import milestone 6), the sections this plan owns (theme, autosave interval, minimum gap between saves, auto-open, backup interval and retention, About), and the registration of every other plan's section.
- Acceptance criteria: a household setting edit is undoable and saved with the file; a machine setting edit is not in the file; defaults and reset work; switching a module off hides its pages and close items and keeps its data, and switching it back on restores them, and both are undoable; an account left at "Decide later" shows "Needs a choice" on the Accounts page.
- Verified by: component tests and an integration test.

### 5. Backups and the corrupt-file flow

- Does: the backup policy in the host, the retention and location settings, listing backups for a file, Open a backup from the error dialog and the start screen, and the prompt when one is opened, with its two settings (Approach, point 6). Opening a backup writes its [audit entry](audit-log.md): into the first write of a new file, otherwise without marking the file unsaved.
- Acceptance criteria: a backup is made on open, and at an autosave that wrote changes only when at least the configured minutes (default 15) have passed since the last backup, tested with a fixed clock; a manual save never makes one by itself; retention deletes the oldest only and never the one just written; opening a backup asks where to save before the budget opens, for a damaged and for a missing original; the answer is stored and preselected next time; "Don't ask again", at the bottom left, is off by default, and when it is on the prompt is skipped and the stored answer used, with "new file" still opening the save dialog; both can be changed in Settings; "new file" writes the file, with the restore's audit entry, before the budget opens and never touches the damaged one; "in the original's place" leaves the damaged file untouched until the first save; cancelling opens nothing and stores nothing; every later save, autosave and the save after an import included, goes to the chosen file without asking; the error names the failure code and never content.
- Verified by: integration tests on real temporary folders on Windows and macOS, and component tests and an end-to-end scenario of the prompt.

### 6. Records and documents

- Does: AD-5, AD-11 (the new machine settings), AD-12 (backup policy) and AD-19 (save encoding in a worker, and the line in `09_07_host_interface.md` saying the core runs on the main thread) updated as built, AD-8 and `02_constraints.md` where they say an import saves immediately, the design notes, the PRD assumptions closed where decided, arc42 `key_files`, the README and the one-page household instructions where they list settings.
- Acceptance criteria: all checks and test kinds pass.
- Verified by: CI.

## Requirements

- Privacy: recent files and backup paths are machine data; logs carry counts and outcomes, never names or paths (AD-12).
- Security: a backup is read with the same schema checks as any file; a path comes only from a dialog the person used (`PathGrants`).
- Logging: save, autosave, backup and restore outcomes at Info; refusals (changed on disk, lock held) at Warn, by code.
- Accessibility: focus order and names for the start screen, navigation, command bar and the three-way close prompt.

## Risks

- Undo is planned last but every earlier plan produces change sets for it. Mitigation: all plans tag parts per AD-5 from the first command, and milestone 1 of the setup plan already inverts exactly; a gap found here is a fix in the owning plan.
- Autosave while a dialog is half-complete could save a partial import. Mitigation: only confirmed commands change the model; dialogs hold their own state.

## Decisions

Answered by Jeremy:

1. The order stays. Earlier plans add their pages to the renderer's existing shell (the layout foundation's navigation variants). The first Settings section is CSV import milestone 6, which creates a minimal Settings page and section registry; milestone 4 here adopts and completes them. This plan owns navigation wiring, the command bar, the start screen and the month picker.
2. Backups are made on open, then at an autosave that wrote changes if at least X minutes have passed since the last backup; X is a machine setting in Settings with a default of 15 (revised from every autosave). The newest 20 are kept; the count is a proposal and, at 15 minutes, spans about five hours of continuous work, so a longer-reaching rule may be wanted. AD-12's 10-copy interim and `BACKUPS_KEPT` are updated at milestone 6.
3. The start screen shows whether other recent files are locked, by reading the sidecar lock read-only.
4. A minimum gap between saves, a machine setting with a default of 5 minutes (H1.6.4, mechanism in item 2 under Approach). It narrows H1.6.2: imports no longer save at once; the PRD and the [CSV import plan](csv-import.md) now say so.
5. Saves are asynchronous and seamless: encoding runs in a worker and the write is async, so a save never blocks the UI (item 3 under Approach; the long-task limit is a proposal to confirm at milestone 2).
6. Opening a backup asks at once where to save: in the original's place or to a new file. Waiting until the first save was rejected, because autosave would be off until then and work could be lost. The answer is kept as a setting, and a "Don't ask again" checkbox, off by default, skips the prompt; both can be changed in Settings (item 6 under Approach, built in milestone 5).
