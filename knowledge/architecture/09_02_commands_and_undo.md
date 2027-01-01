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

_Decision._ Every change to the model is a command. Its planner turns it into a change set, and one lock guard refuses a change set that touches a locked month. C1.12, H1.8, I1.11 and T1.11 are therefore one check, not many. A second check inside the domain types is planned ([month-end plan](../../plans/month-end-review-and-locking.md), milestone 1).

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

_Change sets._ Each part holds one record's value and list position before and after, so inverting a change set restores the model exactly. Commands carry their own ids and dates, so the same command on the same model always gives the same result.

```mermaid
classDiagram
  direction LR
  class Command {
    kind
    ids, dates and values
  }
  class ChangeSet {
    touchedMonths
  }
  class ChangePart {
    kind
    scope: global or a month
    otherMonth: a pair across two
    before
    after
  }
  Command ..> ChangeSet : planned into
  ChangeSet *-- "0..*" ChangePart : parts
```

_Changes across many months,_ such as saving a rule, leave out the locked months, which the planner is told, instead of being refused for them.

_Modules._ A module registers its own commands, planners and part handlers ([09_04_modules.md](09_04_modules.md)), and a command of a module that is not active is refused. Adding or editing a shared account also asks each active module for its part, and a module can refuse. An account cannot be deleted while a module still uses it.

The month calendar is shared, so closing will cover every enabled module: each adds its checklist items and freezes its own figures, and a closed month is locked for all of them. Enabling a module later adds items to open months only; disabling one keeps its data and leaves closed months as frozen.

_Consequences._ Nothing else may change the model; the UI, the importer and undo all take this path. The undo history and closing are not built yet.

## AD-5. Undo replays month-tagged change sets

_Context._ Undo must survive saving (H1.7) and never alter a locked month (H1.8); closing is not undoable (M1.14).

_Decision._ An undo entry is a change set, and undo applies its inverse. Each part is tagged with its month, or `global` for accounts, rules and categories. An observation the person adds or removes is `global` in the code today, although it touches its month; the undo history needs that tag first. When a month closes, each part of every entry is to be sorted (dashed, as none of it runs yet):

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

- Undoing only part of an import relaxes I1.15's "one step" (recorded in the PRD).
- A rule change is a global part, the rule, plus the recategorized lines of each month. After January closes, undoing it reverts the rule and February's lines.
- Two changes can belong to two months, so only those stop undo: a decision about a transfer pair, such as confirming one between a January and a February line, and replacing a pending transaction whose date moved to another month.
- The one account change with a month is the starting balance date an import sets. It goes with the import's first row.
- Reopening a month does not bring its removed parts back, and is not undoable itself.

_Status._ Month tags, inverting a change set, taking closed months out of one and finding where undo must stop are built. The history that uses them is not ([app shell plan](../../plans/app-shell-and-settings.md)).

_Consequences._ Undo is command and inverse, not whole-model snapshots. The audit log is to read the same change sets.
