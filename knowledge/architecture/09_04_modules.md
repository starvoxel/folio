---
section: '09.04'
title: 'Modules and the registry'
lifecycle: published
tags: [decisions, file, modules]
key_files:
  - packages/core/src/file/modules.ts
  - packages/core/src/file/module-registry.ts
  - packages/core/src/file/carried-references.ts
  - packages/core/src/shared/module-contract.ts
  - packages/core/src/modules/household/enable-household.ts
  - packages/core/src/commands/module-commands.ts
  - packages/core/src/commands/module-state.ts
  - packages/renderer/src/module-host/active-modules.tsx
  - packages/renderer/src/app/open-budget-modules.tsx
  - packages/core/src/budget/create-budget.ts
---

> Decisions AD-2, AD-3 and AD-4 as they apply to modules (AD-3 and AD-4 state their own module rules in their sections). The container itself is in [09_05_budget_file.md](09_05_budget_file.md). The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## Modules in one file

Folio is a set of modules sharing one file, each usable alone: Household and Net worth. The shared core is always on: settings, accounts and their owners, dated observations, the months and the audit log. A module adds parts and never changes the core's. Each module has its own version and its own migration chain, which sees only that module's parts.

_Shared kinds._ A record kind is shared only when two or more modules need the same record's identity and it means something without any module. Otherwise it stays in its module, and others read it through a published interface (AD-3). A kind that starts in a module is promoted when a second module needs it, by a migration of both modules' versions. Ids are global and typed, and records refer to each other by id only, so promotion moves a record's home and no reference to it. Adding a kind to this catalogue changes this section.

| Kind         | Id                       | Extension rule                                                    | Reference rule                                                   |
| ------------ | ------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| Settings     | none (one record)        | Each module keeps its own settings in its own part                | Not applicable                                                   |
| Accounts     | `Id<'Account'>`          | Per-module records keyed by the account id                        | Deleting is refused while any module refers to it; archive works |
| Owners       | `Id<'Person'>` (bare id) | None; there is no person record                                   | No record to delete, so none                                     |
| Observations | `Id<'Observation'>`      | A module reads them by subject; it adds none of its own fields    | Removing one is refused while another module's record cites it   |
| Months       | `YearMonth`              | Each module freezes its figures in its own part, keyed by month   | Never deleted                                                    |
| Audit log    | none (append-only)       | Entries will name the module that made the change (not yet typed) | Never deleted                                                    |

How far the reference rules are enforced:

| Rule                                                            | Today                                                                                                                                                                                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An account a registered module holds records of                 | Refused; Household reports its transactions this way                                                                                                                                                                    |
| An account a registered module declares a reference to          | Refused, whether the part has a typed model field or lives in `moduleParts`. No shipped module declares one                                                                                                             |
| An account a carried module mentions (any occurrence of its id) | Refused, and its type is fixed, since the module may hold its transactions. `modulesMentioning` counts any mention because it cannot tell a reference from a coincidence                                                |
| An observation another module cites                             | Refused while a carried module mentions it, alone or with its account. A registered module cannot declare such a reference yet; none cites one ([foundation plan](../../plans/modular-file-foundation.md), decision 12) |

## Read, carry or refuse

Opening decides for each optional module the manifest lists, so an older app never loses or alters what a newer one wrote:

```mermaid
flowchart TD
    A[Module listed in the manifest] --> B{Does this app<br/>know the module?}
    B -- no --> C[Carry]
    B -- yes --> D{Is the listed version<br/>newer than the app's?}
    D -- yes --> C
    D -- no --> E[Migrate, check and read its parts]
    C --> F[Checksum, size limits and JSON only]
    F --> G[Keep the exact bytes and version,<br/>write them back on save]
    H[Module switched on in settings<br/>but not listed] --> I{Does this app<br/>know the module?}
    I -- yes --> J[Refuse the file]
    I -- no --> K[Open]
```

- `newerFormat` applies only to the container, whose version is also the shared core's.
- A carried module's registered parts are neither looked for nor read, so a carried Household leaves the categories empty. Its commands are refused, because a save writes the carried bytes and would drop what they changed.
- A part is known by its module and name together (`partKey`), so two modules may both have `preferences`, and a carried module may use a name another module has. One module may not repeat a name.
- Names are checked before any becomes a path in the zip: module and part names match a pattern, a carried file sits in `<module>/` with a name that starts with a letter or digit, and a registered part must keep its file.
- A file lists at most 16 modules, counting the registered ones, which is also what the log accepts.
- The log gets the modules and versions at Info and each carried module's name at Warn, from a closed event whose names are pattern-checked at the IPC boundary.

Modules add themselves through a host ([05.02 Module host and modules](05_02_modules.md)).

## Switching a module on and off

`enabledModules` in the shared settings (AD-11) lists the modules that are on. `enableModule` adds the name with the module's empty parts and whatever it asked for, such as Household's Income category and its settings for the accounts already there; `disableModule` removes the name and keeps the data. Both are change sets with an exact inverse. A new budget switches on both shipped modules unless setup says otherwise.

- An account added while Household was off or carried has no household settings. Switching on gives each the defaults of its type; one of type Other has none (S1.4), so it gets what the command carries for it, or stays without. Editing the account gives it settings later. Until then the Accounts page says "Needs a choice" and the account is left out of imports and analysis. A choice nothing can take is refused, never dropped.
- A module's parts are written when it is on or holds any content, and read only when the manifest lists it. A file with only Net worth has no Household part.
- The setup steps a file records are names, so a step of a module this app does not know is kept.
- Parts of a registered module with no typed field in the model live in `moduleParts`, by module and name.
- While a module is off, its month-close items and published functions are not used, so a consumer falls back to manual entry. Nothing closes a month or publishes a function yet.

A module is active when this build has it, it is switched on and it is not carried. What it takes part in (`commands/module-state.ts`):

| Takes part in                                            | Active | Off | Carried                           |
| -------------------------------------------------------- | ------ | --- | --------------------------------- |
| Its own commands                                         | Yes    | No  | No                                |
| Adding and editing an account                            | Yes    | No  | No                                |
| Guarding an account, and cleaning up after one that goes | Yes    | Yes | No, its bytes are scanned for ids |
| Being switched on                                        | –      | Yes | No                                |
| Applying and auditing changes                            | Yes    | Yes | Yes, undo may reach back          |

- A command of a module that is not active is refused with `moduleNotActive`, as is adding or editing an account with fields of its own, and switching on a carried one with `moduleCarried`. Each writes one Info line with the module and the command's kind.
- The open budget names its active modules from that same function. `OpenBudgetModules` gives the screens a registry with only those, read with `useActiveModules`, so a module that goes off takes its pages, menu commands, account facts, form fields, cards, dialogs, drop listeners and Settings sections with it, and brings them back without a restart. Setup reads every module with `useAllModules`. With no budget open nothing is switched off, so a dropped file is still answered, but the shell leaves out the modules' pages and commands.
- What a module passes to `whenActive` starts when it becomes active in the open budget, and is stopped when the module goes off or the budget closes.
- The document passes the carried modules of the file it opened to every command, so no caller can leave them out.
