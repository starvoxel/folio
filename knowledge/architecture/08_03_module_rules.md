---
section: '08.03'
title: 'Module rules'
lifecycle: published
tags: [crosscutting, modules, file]
key_files:
  - packages/core/src/file/modules.ts
  - packages/core/src/file/module-registry.ts
  - packages/core/src/file/carried-references.ts
  - packages/core/src/shared/module-contract.ts
  - packages/core/src/modules/household/enable-household.ts
  - packages/core/src/commands/module-commands.ts
  - packages/core/src/budget/create-budget.ts
---

> What holds for every module. How the host starts them is in [05.02 Module host and modules](05_02_modules.md).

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

| Rule                                                            | Today                                                                                                                                                                                        |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An account a registered module holds records of                 | Refused; Household reports its transactions this way                                                                                                                                         |
| An account a registered module declares a reference to          | The check exists, but no module declares a reference, and it looks only in `moduleParts`, not in parts with a typed model field                                                              |
| An account a carried module mentions (any occurrence of its id) | `modulesMentioning` does the scan, counting any mention because it cannot tell a reference from a coincidence, but the app does not pass it to the delete command yet, so nothing is refused |
| An observation another module cites                             | Not enforced; no module cites one ([foundation plan](../../plans/modular-file-foundation.md), decision 12)                                                                                   |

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
- A carried module's registered parts are neither looked for nor read, so a carried Household leaves the categories empty. _Limit._ Its commands are still accepted, and what they add is lost at the next save, which writes the carried bytes.
- Names are checked before any becomes a path in the zip: module and part names match a pattern, a carried file sits in `<module>/` with a name that starts with a letter or digit, and a carried part may not take the summary's or another module's part name. A registered part must keep its module and file.
- A file lists at most 16 modules, counting the registered ones, which is also what the log accepts.
- The log gets the modules and versions at Info and each carried module's name at Warn, from a closed event whose names are pattern-checked at the IPC boundary.

Modules add themselves through a host ([05.02 Module host and modules](05_02_modules.md)).

## Switching a module on and off

`enabledModules` in the shared settings (AD-11) lists the modules that are on. `enableModule` adds the name with the module's empty parts and whatever it asked for, such as Household's Income category; `disableModule` removes the name and keeps the data. Both are change sets with an exact inverse. A new budget switches on both shipped modules unless setup says otherwise.

- A module's parts are written when it is on or holds any content, and read only when the manifest lists it. A file with only Net worth has no Household part.
- The setup steps a file records are names, so a step of a module this app does not know is kept.
- Parts of a registered module with no typed field in the model live in `moduleParts`.
- While a module is off, its month-close items and published functions are not used, so a consumer falls back to manual entry. Nothing closes a month or publishes a function yet. _Limit._ Commands do not check that their module is on, and not every screen does: Household's account facts still show.

## Reading another module

Between modules, as with classification, there is one owner for each answer: a module publishes read-only functions in one file, and another uses them only as optional dependencies, falling back to manual entry when the module is off. An architecture check refuses any other import between modules (AD-14).
