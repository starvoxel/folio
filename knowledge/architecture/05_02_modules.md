---
section: '05.02'
title: 'Module host and modules'
lifecycle: published
tags: [structure, modules]
key_files:
  - packages/core/src/startup.ts
  - packages/core/src/module-host/module-host.ts
  - packages/core/src/module-host/module-types.ts
  - packages/renderer/src/ui-startup.ts
  - packages/renderer/src/module-host/ui-module-host.ts
  - packages/core/src/shared/module-contract.ts
  - packages/core/src/file/module-registry.ts
  - packages/core/src/modules/household/register.ts
  - packages/core/src/modules/networth/register.ts
  - packages/renderer/src/modules/household/register.ts
  - packages/host-api/src/file-events.ts
---

> A module adds its parts, commands and screens itself, so the shared core and shell never name it.

## Overview Diagram

```mermaid
flowchart LR
  startup["Two startup lists"] --> hosts["ModuleHost and<br/>UiModuleHost"]
  household["Household"] --> hosts
  networth["Net worth"] --> hosts
  hosts --> registry["Registries the codec,<br/>commands and screens read"]
```

## Motivation

The modules share one file and each is usable alone. What they share, and what happens to one that an older app does not know, is in [09_04_modules.md](09_04_modules.md).

## Contained Building Blocks

| Module    | Today                                                                                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Household | Accounts' analysis settings, CSV import, transactions, transfers, categories and rules ([05.06 Statement import](05_06_import.md), [05.07 Household records and rules](05_07_household_records.md)) |
| Net worth | Its switch and an empty part; the features are planned ([net worth plan](../../plans/net-worth.md))                                                                                                 |

## Important Interfaces

This is the rule for everything a module adds, now and later. A module exports one object from its `register.ts` and adds itself to each place through a host. Both halves of the app work this way, at app start, whichever modules a file switches on:

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-229px, 21px); } .sectionTitle { transform: translate(-204px, -15px); } g:has(.loopText) ~ g:has(.loopText) .loopText { transform: translate(-433px, 21px); } g:has(.loopText) ~ g:has(.loopText) .sectionTitle { transform: translate(-408px, -15px); } .messageText:nth-of-type(4) { transform: translate(84px, 0); } .messageText:nth-of-type(6) { transform: translate(96px, 0); } .messageText:nth-of-type(7) { transform: translate(43px, 0); }"}}%%
sequenceDiagram
    participant S as Startup list
    participant T as startModules /<br/>startUiModules
    participant M as Module's register.ts
    participant H as ModuleHost /<br/>UiModuleHost
    participant R as Registry
    S->>T: the modules, in order
    loop each module
        T->>M: register(host)
        M->>H: add to each place it needs
        H-->>T: what the module added
    end
    T->>R: compose
    alt clashing or malformed
        R-->>S: throw, the app does not start
    else all fit
        R-->>S: the registry
    end
```

| Half     | Startup list                 | A module can add                                                                                                                                                                                                                                                                         |
| -------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core     | `core/src/startup.ts`        | Parts, migrations, command planners, change kinds, its part in account changes, references, checks an opened file must pass, the month close, published functions, what switching on needs                                                                                               |
| Renderer | `renderer/src/ui-startup.ts` | Its label, setup screens, account form fields, account facts and cards, Settings sections, its pages, its commands in the menu and command bar, dialogs and other layers drawn over every page, why it holds an account, what runs while it is active, what it logs of a refused command |

- A new place to add to is a new method on a host, never a list or an import of a module's name elsewhere. The rule `only-startup-imports-modules` fails any file but the two startup lists and the core's public `index.ts` that imports from a module's folder. Nor may any file read a startup list but the app's entry (`mount-app.tsx`), the save worker, and the core's `index.ts` for types alone (`only-the-app-entry-imports-a-startup-list`); everything below receives the registry, through the package's `@folio/core/startup` entry point. The first rule cannot see a shared file that uses a module's record through `@folio/core`; review checks that.
- Registering a command, change kind, page, menu command, setup screen or Settings section twice throws while the module registers.
- A module imports another only through its `published.ts`.
- There is no global state in the core: the codec and the commands take a registry, and a test starts its own modules. A test-only fixture module shows that a new module needs no change to the shared core. The renderer's `App` takes its registry the same way.
- What the core's types must know of a module (commands, failure codes, model fields, change kinds, account and audit fields) are empty interfaces in `module-host/module-types.ts`, which the module fills with `declare module`. In the renderer a module has its own entry in `ModuleDrafts`, for the setup draft, and in `ModuleDialogRequests`, for what its dialog opens with.
- A few lists stay closed on purpose. The app fixes which pages can exist and their order (H1.4); a module brings the title, icon and screen of its own, and a page with no screen shows a placeholder. Overview, Accounts and Settings are the app's own: a module adds to them but cannot replace them. A module's pages and commands show only while it is active in the open budget, and a page that goes gives way to Overview. Its commands stay in the page, between the app's own, and the native menu never sends them. App state knows that a module's dialog is open, not what it is. The log's events are one closed list, `file-events.ts` in `host-api`. It joins the shared core's events with one file per module, which holds the module's event fields and their checks; `file-event-log.ts` in the desktop app joins each event's level and text the same way. No module registers an event at run time.
- Each module keeps its test ids in its own `test-ids.ts`. Its fields in a shared form get their ids from the form, so the form names none of them.
