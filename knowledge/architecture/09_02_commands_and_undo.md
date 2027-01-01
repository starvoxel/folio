---
section: '09.02'
title: 'Commands and undo'
lifecycle: published
tags: [decisions, domain, commands]
key_files:
  - packages/core/src/commands/apply-command.ts
  - packages/core/src/commands/lock-guard.ts
  - packages/core/src/commands/change-set.ts
---

> Decisions AD-4, AD-5. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-4. Every change is a command, checked by one lock guard

_Decision._ Every change to the model is a command. Its planner turns it into a change set, and one lock guard refuses a change set that touches a locked month. C1.12, H1.8, I1.11 and T1.11 are therefore one check, not many. A second check inside the domain types is planned ([month-end plan](../../plans/month-end-review-and-locking.md), milestone 1).

How it works is in [08.02 Commands, undo and audit](08_02_commands_undo_audit.md).

_Consequences._ Nothing else may change the model; the UI, the importer and undo all take this path. The undo history and closing are not built yet.

## AD-5. Undo replays month-tagged change sets

_Context._ Undo must survive saving (H1.7) and never alter a locked month (H1.8); closing is not undoable (M1.14).

_Decision._ An undo entry is a change set, and undo applies its inverse. Each part is tagged with its month, or `global` for accounts, rules and categories. An observation the person adds or removes is `global` in the code today, although it touches its month; the undo history needs that tag first. How it works is in [08.02 Commands, undo and audit](08_02_commands_undo_audit.md).

_Consequences._ Undoing only part of an import relaxes I1.15's "one step" (recorded in the PRD). Undo is command and inverse, not whole-model snapshots. The audit log is to read the same change sets.
