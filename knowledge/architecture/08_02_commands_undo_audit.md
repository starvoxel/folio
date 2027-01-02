---
section: '08.02'
title: 'Commands, undo and audit'
lifecycle: published
tags: [crosscutting, commands, logging]
key_files:
  - packages/core/src/commands/apply-command.ts
  - packages/core/src/commands/command.ts
  - packages/core/src/commands/command-kind.ts
  - packages/core/src/commands/failure.ts
  - packages/core/src/commands/planner.ts
  - packages/core/src/commands/change-set.ts
  - packages/core/src/commands/change-handler.ts
  - packages/core/src/commands/account-participant.ts
  - packages/core/src/commands/lock-guard.ts
  - packages/core/src/commands/audit.ts
  - packages/core/src/commands/audited-entity.ts
  - packages/core/src/budget/module-command.ts
---

> One path changes the model, and undo and the audit log read what it produces. Why: [AD-4: Every change is a command](09_02_commands_and_undo.md#ad-4-every-change-is-a-command-checked-by-one-lock-guard), [AD-5: Undo replays month-tagged change sets](09_02_commands_and_undo.md#ad-5-undo-replays-month-tagged-change-sets) and [AD-10: An audit log, not event sourcing](09_11_logging_and_audit.md#ad-10-an-audit-log-not-event-sourcing).

## The command path

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-227px, 21px); } .sectionTitle { transform: translate(-202px, -15px); } g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-139px, 21px); } g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-114px, -15px); } .messageText:nth-of-type(6) { transform: translate(-80px, 0); } .messageText:nth-of-type(7) { transform: translate(104px, 0); } .messageText:nth-of-type(9) { transform: translate(-77px, 0); } .messageText:nth-of-type(11) { transform: translate(136px, 0); }"}}%%
sequenceDiagram
  participant caller as Screen or importer
  participant document as Budget document
  participant apply as applyCommand
  participant planner as Planner (core or module)
  participant guard as Lock guard
  caller->>document: Dispatch a command
  document->>apply: Model, command, locked months
  apply->>planner: Plan the change
  alt planner refuses
    planner-->>apply: Failure
  else planned
    planner-->>apply: Change set
    apply->>guard: Months it touches
    guard-->>apply: Free, or the locked months
  end
  alt refused by either
    apply-->>document: Failure, model unchanged
  else free
    apply->>apply: Apply each part
    apply-->>document: New model and change set
    document->>document: Keep the model, mark it unsaved
  end
  document-->>caller: Result
```

_Change sets._ A command is planned into a change set ([05.01 Core](05_01_core.md#commands-and-change-sets)).

_Changes across many months,_ such as saving a rule, leave out the locked months, which the planner is told, instead of being refused for them.

_Modules._ A module registers its own commands, planners and part handlers ([08.03 Module rules](08_03_module_rules.md)), and a command of a module that is not active is refused ([08.03 Switching a module on and off](08_03_module_rules.md#switching-a-module-on-and-off)). Adding or editing a shared account also asks each active module for its part, and a module can refuse. An account cannot be deleted while a module still uses it.

The month calendar is shared, so closing will cover every enabled module: each adds its checklist items and freezes its own figures, and a closed month is locked for all of them. Enabling a module later adds items to open months only; disabling one keeps its data and leaves closed months as frozen.

## Undo

An undo entry is a change set, and undo applies its inverse. Each part is tagged with its month, or `global` for accounts, rules and categories. An observation the person adds or removes is `global` in the code today, although it touches its month; the undo history needs that tag first.

When a month closes, each part of every entry is to be sorted (dashed, as none of it runs yet):

```mermaid
flowchart TD
  part["A part of an<br/>undo entry"] -.-> closed{"Belongs to the<br/>month that closed?"}
  closed -.->|no| keep["Kept, undo<br/>works as before"]
  closed -.->|yes| both{"Also belongs to<br/>an open month?"}
  both -.->|no| remove["Removed for good;<br/>the entry's other parts stay"]
  both -.->|yes| stop["Entry dropped; undo stops<br/>there and names the month"]
```

The history below runs in order. The letters say what each step is: I an import, F a February edit, C closing January, U an undo.

```mermaid
sequenceDiagram
  actor person as Person
  participant history as Undo history
  person->>history: I-1: import January and February rows
  person->>history: F-1: edit February
  person->>history: C-1: close January
  Note over history: C-1 takes the January<br/>rows of I-1 out
  person->>history: F-2: edit February again
  person->>history: U-1: undo
  history-->>person: F-2 undone
  person->>history: U-2: undo
  history-->>person: F-1 undone
  person->>history: U-3: undo
  history-->>person: I-1 undone for February only
```

- A rule change is a global part, the rule, plus the recategorized lines of each month. After January closes, undoing it reverts the rule and February's lines.
- Two changes can belong to two months, so only those stop undo: a decision about a transfer pair, such as confirming one between a January and a February line, and replacing a pending transaction whose date moved to another month.
- The one account change with a month is the starting balance date an import sets. It goes with the import's first row.
- Reopening a month does not bring its removed parts back, and is not undoable itself.

_Status._ Month tags, inverting a change set, taking closed months out of one and finding where undo must stop are built. The history that uses them is not ([app shell plan](../../plans/app-shell-and-settings.md)).

## The audit log

```mermaid
flowchart LR
  cmd["Command"] --> set["Change set<br/>(its inverse for an undo)"]
  set --> entry["auditEntryFor"]
  handlers["Each module's rules<br/>for its own changes"] --> entry
  entry -.-> part["audit part<br/>of the budget file"]
```

_What an entry holds:_ when; the command, and whether it was an undo; the months touched; each entity by kind and id, and whether it was added, removed or changed; and a summary that counts entities by kind, month and change.

_Money-relevant fields_ are kept before and after; every other kind is recorded by kind and id only:

| Entity                       | Fields                                             |
| ---------------------------- | -------------------------------------------------- |
| Transaction                  | Amount, line categories, fraud flag, pending state |
| Observation                  | Value                                              |
| Account                      | Starting balance                                   |
| Household's account settings | Analysis flag, transfer treatment                  |
| Transfer decision            | What was decided                                   |

- An entry never holds a description, a note or a row's raw text.
- The audit log never feeds diagnostic logging, which stays free of financial data.

_Not built yet._ Nothing in the app calls `auditEntryFor`; closing a month writes the first entries ([month-end plan](../../plans/month-end-review-and-locking.md), milestone 3). Until then the file carries the part unread.
