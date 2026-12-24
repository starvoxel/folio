---
section: '09.02'
title: 'Commands and undo'
lifecycle: published
tags: [decisions, domain, commands]
key_files:
  - packages/core/src/commands/apply-command.ts
  - packages/core/src/commands/command.ts
  - packages/core/src/commands/command-kind.ts
  - packages/core/src/commands/failure.ts
  - packages/core/src/commands/planner.ts
  - packages/core/src/budget/module-command.ts
  - packages/core/src/commands/change-set.ts
  - packages/core/src/commands/change-handler.ts
  - packages/core/src/commands/account-participant.ts
  - packages/core/src/commands/lock-guard.ts
---

> Decisions AD-4, AD-5. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-4. Every change is a command, checked by one lock guard

_Decision._ All mutations are command objects that produce a change set. Before a change set is applied, one lock guard computes the months it touches and refuses it if any is locked. Domain types also refuse edits to locked lines as a second check. This makes C1.12, H1.8, I1.11 and T1.11 one check rather than many.

_Consequences._ No code path may mutate the model except through a command; the UI, the importer and undo all use the same path.

_Modules._ A month has one state in the shared calendar, and closing covers every enabled module: each module's `CloseParticipant` adds its checklist items and freezes its own figures in its own part, keyed by month. The lock guard refuses a change to any module's data in a closed month. Each module declares its commands, their refusal codes and their planner functions in its own folder and registers the planners with the module host ([09_04_modules.md](09_04_modules.md)). Switching a module on adds its items to open months only; switching it off keeps its data and leaves closed months as frozen.

_Implementation._ `applyCommand` in `packages/core/src/commands/` looks the command's kind up in the shared core's planners and the ones the registered modules bring, and refuses a command of a module this build does not register. The planner makes a change set, whose kinds of part are the core's (`PART_KIND`) and those the modules register, each with a handler that applies and audits it; `applyCommand` then runs `checkLocks` on its `touchedMonths`, and applies it; the model is never changed in place. `command.ts` holds only the commands on shared records (their kinds are in `command-kind.ts`), and `failure.ts` only the codes any command can give. A module splits its commands by area: each `*-commands.ts` file has the area's kinds, codes, command types and a `Planners` map whose type forces one function per kind. A new command changes only that file; a new area is added to the unions and the planner map in the module's `commands.ts`; a new module declares its commands and codes in its `register.ts`, and `budget/module-command.ts` composes the `Command` type from what the modules declared. A command on a shared account asks each module's `AccountParticipant` for its part: what it adds, changes or removes with the account, and whether it still uses it. Callers supply ids and dates, so a command is deterministic. Each part records an entity's value and list position before and after, so `invertChangeSet` restores the model exactly (a property test checks this). Account and category parts are `global` (AD-5); a transaction part is tagged with its date's month, and an observation part may be (the known balances an import writes are). A transfer decision is tagged with its line's month, and a pair across two months with both (`scope` and `otherMonth`). `withoutMonths` takes closed months' parts out of a change set, so inverting the rest undoes only open months, and `monthsStoppingUndo` names the closed months of a part that is also in an open one, where undo must stop; the undo history that applies it when a month closes is not built yet. The transaction check an account rule needs (delete, change type) reads the model's transactions. `CommandContext` supplies what the model lacks: the locked months, the registry, and which carried modules mention an account, which refuses a delete (AD-2). The records these commands change are in [09_03_shared_records_and_household.md](09_03_shared_records_and_household.md), and the modules in [09_04_modules.md](09_04_modules.md).

## AD-5. Undo replays month-tagged change sets

_Context._ Undo must survive saving (H1.7), must never alter a locked month (H1.8), and close is not undoable (M1.14). Example to support: Jan, Feb and Mar are open; you work in Feb, close Jan, then work in Feb again. Undo must walk back through all of the Feb work.

_Decision._ Each undo entry is a change set whose parts are tagged with the month they belong to, or "global" for accounts, rules and categories. The one account change with a month is the starting balance date an import sets, which stays with the import's first row. Undo applies the inverse of each part.

- Closing a month removes that month's parts from every entry and keeps the rest. Undo then walks back through other months' work as normal.
- A rule change is a global part (the rule definition) plus per-month parts (recategorizations). After January closes, undoing it reverts the rule and February's recategorizations; January keeps its frozen values.
- An import that covered January and February, undone after January closed, removes only February's rows. This relaxes I1.15's "one step" (recorded in the PRD).
- The one case that stops undo: a part that cannot be split by month, such as confirming a transfer pair between a January and a February line. Its entry is dropped and undo stops there with a message naming the locked month.
- Reopening a month does not bring back its removed parts. Reopen itself is not undoable.

_Consequences._ Undo is command-and-inverse, not whole-model snapshots. The same change sets drive dirty tracking, lookup indexes and the audit log.
