# Plan: Module boundaries

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Approved           |
| Approved by | Jeremy, 2026-12-29 |
| Created     | 2026-12-27         |
| PR code     | J                  |

## Goal

Add what belongs to a module only while that module is on, and let modules reach each other only through read-only APIs. Today every module is active from app start, and any code can read any module's data. The [analysis](../knowledge/research/module-boundary-analysis.md) has the evidence; its defect numbers (1a to 1f) are used here.

## Scope

- In: the two defects that damage saved files (1a, 1b); one definition of "active module"; module APIs; moving module-specific pages, commands, dialog state, test ids and log events out of shared files; private module data; part names per module; the checks that enforce each boundary.
- Out: the Open flow, the Modules switches in Settings and the undo history ([app shell plan](app-shell-and-settings.md)); net worth itself; loading a module's code on demand, which milestone 9 makes a small change if it is wanted later; the `.csv` drop filter, until a second module takes files.

## Approach

Extends AD-2, AD-3, AD-4 and AD-14. Affected arc42 sections: 04, 09.02 to 09.05, 09.07, 09.08, 09.11.

```mermaid
flowchart LR
  build["Registry: every module in the build"] --> codec["Codec reads and writes files"]
  build --> active["Active modules"]
  file["Open budget: enabled and carried"] --> active
  active --> core["Commands, account hooks, close"]
  active --> ui["Pages, menu, dialogs, facts, fields"]
  active -->|value or named reason| api["Module APIs"]
```

1. _One definition of active._ A module is active when it is in the build, switched on, and not carried (its data is not from a newer Folio). One function works this out; callers receive the result and never filter or import a registry. A module's `start` runs when it becomes active and returns its `stop`.
2. _What does not depend on active:_ applying and auditing changes, because undo may reach back past a switch-off; file schemas, migrations and checks; and, for a module that is off but readable, the account guards and clean-up, because it still holds data. A carried module takes part in none of the hooks: its bytes are kept and scanned for ids.
3. _APIs are the only way between modules._ Each module may offer one typed API in `modules/<name>/api.ts`, with as many read-only endpoints as others need. An API can always be called. Every endpoint returns a `Result`: its value, or one shared "unavailable" error whose named reason is the first that applies of `moduleNotInBuild`, `moduleCarried` and `moduleOff`. The module host checks this before the endpoint runs, so no module repeats the check, and the type check makes the caller handle both outcomes. A module declares which APIs it uses, and a circle is refused at start. An endpoint is added with its first consumer, never ahead of it. This replaces `publish()` and `published.ts`.
4. _No API changes data._ A module changes only its own records. A change that spans modules goes through the shared core and its hooks, as adding an account does, so undo and the month lock stay in one place.
5. _The shell and the shared core get no special access._ They see what a module registers with its host, and nothing else.
6. _Each check lands with its boundary,_ with a fixture that breaks it, as `tests/architecture/boundaries.test.ts` does now.

## Milestones

One PR each, in order. Milestones 1 to 5 land before app shell milestone 3, which adds Open. Milestones 7 to 9 land before net worth. Which branch the first one starts from is decided when work starts.

### 1. Protect files with a carried or switched-off module

- Does: refuses a module's commands unless it is active, with a failure code of its own; logs each refusal; leaves carried modules out of the account hooks; refuses switching a carried module on; connects the scan of carried modules to the delete guard; lets a declared reference read a typed part. Adding an account while a module is off adds no record for that module.
- Acceptance criteria: 1a, 1b, 1c and 1e each have a test that failed before; with Household carried, every core command either is refused or gives a file that the newer version opens with nothing lost; deleting an account that a carried module mentions is refused and names the module; a refused command writes one Info line with the module and command kind, and nothing else.
- Verified by: unit tests, and a round trip through the codec between two versions of a module.

### 2. Part names per module

- Does: a part is identified by its module and name, in the manifest checks, the registry and the carry rule, so two modules may both have `preferences`.
- Acceptance criteria: two modules with a part of the same name save and open again; a carried module may use a name another module has; a repeat within one module is still refused.
- Verified by: unit and property tests of the codec. No migration: the format is a draft, and fixtures are regenerated.

### 3. Active modules

- Does: the active-module function, passed through the command context in the core and a hook in the renderer; `UI_REGISTRY` and `SHIPPED_REGISTRY` imported only where the app is put together; `start` and `stop`; a module's own wording for why it holds an account; the log line for switching a module on or off.
- Acceptance criteria: 1f has a test that failed before; with a module off, none of its facts, fields, dialogs or drop listeners exist, and they return when it is switched on without a restart; each switch writes one Info line with the module name; a screen can be tested with a registry of its own.
- Check: only the files that put the app together import a startup list.
- Verified by: unit and component tests, and light and dark screenshots of the Accounts page with Household off.

### 4. Household settings for every account

- Does: any account can lack Household settings, because it was added while Household was off or carried. Switching Household on gives chequing, savings and credit card accounts their defaults, and an account of type Other the choice sent with the switch-on. An account still without settings shows "Needs a choice" on the Accounts page and in its detail view, where a new control sets them; `updateAccount` then creates the settings instead of refusing. Until then the account is left out of imports and analysis.
- Acceptance criteria: 1d has a test that failed before; an account of any type without settings can be given them from the detail view and then imported into; switching on is one change that inverts exactly, with and without the Other choices.
- Verified by: unit and component tests, a keyboard check of the control, and light and dark screenshots.

### 5. Pages, menu commands and dialogs belong to modules

- Does: `addPage` takes the title and icon, with the screen optional so a page not built yet keeps its placeholder, and the shell keeps the fixed order; `addMenuCommand` covers the menu and the command bar. Module commands stay in the page: `importCsv` leaves the bridge's list, since the native menu never sends it. The shell knows only that a module's dialog is open, so `importRequest` moves to Household. `automation.ts` reports the pages shown. H1.4, H1.5 and H1.14 change to say that a module's pages and commands show while it is on.
- Acceptance criteria: with Household off, no Household page or command shows; with no budget open, only Overview, Accounts and Settings show; a page whose module goes off while it is open gives way to Overview; no shared file names `importCsv` (fixes #221).

| Page                                        | Owner                                                                                                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Overview, Accounts, Settings                | The app; modules add cards or sections. Overview is the hub; its cards are only a concept here, and nothing is built for them |
| Transactions, Reporting, Rules & categories | Household                                                                                                                     |
| Net worth                                   | Net worth                                                                                                                     |

- Verified by: component tests, the menu end-to-end test, and light and dark screenshots with Household on and off.

### 6. Test ids and log events belong to modules

- Does: a `test-ids.ts` per module, with the same id values; an event file per module in `host-api` for its fields and validation, and one in the desktop app for its level and text, each composed by one list.
- Acceptance criteria: every id and log line is unchanged; the main process still refuses an event, field or value it does not know.
- Verified by: the existing tests, unchanged in meaning.

### 7. Balances in the shared core

- Does: the current balance, coverage and account activity move to `shared/`; a module supplies its posted amounts through its host; one table ranks the sources and breaks ties (#116).
- Acceptance criteria: every balance test passes, unchanged in meaning; with Household off or not in the build, the Accounts page works and shows balances from observations.
- Verified by: unit and property tests, and the Accounts page component tests run without Household.

### 8. Module data is private

- Does: each module's model fields sit under its own name, and only the module can read them; its account input and audit fields do the same; the save encoder sends any long part in batches.
- Acceptance criteria: no module's field is on `BudgetModel` itself; saving the 30,000-transaction fixture still meets the long-task limit; the bytes of a saved file are unchanged.
- Check: a file outside a module that reads its data fails the build.
- Verified by: the type check, a fixture per rule, and the saving integration test.

### 9. Module APIs and entry points

- Does: the API contract of approach 3; an entry point per module, so `@folio/core` no longer re-exports one; the desktop main process and preload stop including module code, apart from the event files of milestone 6 (#218). No shipped module needs an endpoint yet, so two test-only modules prove the contract.
- Acceptance criteria: a module reads several endpoints of another; with that module off, carried or not in the build, every endpoint returns the matching reason and none of the module's code runs; the type check fails a caller that uses the value without checking the result; a circle is refused at start; the main and preload bundles contain no Household command, schema or import code.
- Check: a module imports nothing of another except its `api.ts`, in the core and the UI; shared code imports no module's entry point.
- Verified by: unit tests, a fixture per rule, and a check of the built bundles.

### 10. Layers in the core and one host surface

- Does: the module types and registry move out of `file/` into a layer of their own; core folders depend one way; a module's UI imports the module host, the design system and named shell helpers, not the shell's internals.
- Acceptance criteria: no two core folders depend on each other both ways.
- Check: a rule per layer, with fixtures.
- Verified by: the architecture tests.

### 11. Household by area

- Does: preferences and change kinds split between import and transfers, as the commands are; text folding moves to `support/`; the transaction record stops depending on import; `HouseholdSettings`, the core's type for the file's settings, becomes `BudgetSettings`.
- Acceptance criteria: preferences and import no longer depend on each other; the bytes of a saved file are unchanged.
- Verified by: the existing tests, unchanged in meaning.

## Requirements

- Security: carried data stays untrusted: validated, never evaluated, and never handed to a module or an API. Module commands never cross the bridge. Log events do, and the main process checks each against its closed list.
- Privacy: log events stay a closed list with fixed fields. No amount, name or description can be logged.
- Logging: a command refused because its module is not active logs the module and command kind at Info (milestone 1); switching a module on or off logs its name at Info (milestone 3); a refused delete logs as it does today.
- Accessibility: "Needs a choice" is text, not colour alone. Focus moves to Overview's heading when an open page goes away.
- Documents: each milestone updates the arc42 sections it changes. Milestone 5 also changes H1.4, H1.5 and H1.14 and the rule in 09.04 that fixes the lists. Milestone 1 replaces decision 16 of the [foundation plan](modular-file-foundation.md), which let a carried module be switched on. Milestone 9 replaces `published.ts` in 09.04 and 09.08.

## Effect on other plans

Made when this plan is approved, in the same PR as the approval:

- App shell milestone 3: says "needs a newer Folio" when a file with a carried module opens.
- App shell milestone 4: switching Household on asks about each account of type Other, with "Decide later".
- Net worth milestone 1: uses the shared balance of milestone 7 here instead of its own.

## Risks

- The change to the model in milestone 8 touches most Household files and conflicts with open work. Mitigation: do it when no Household PR is open.
- Later plans keep building on the old shape until this lands. Mitigation: it comes first in the build order.

## Decisions

Answered by Jeremy, 2026-12-26 and 2026-12-27 unless dated otherwise:

1. Import shows in the command bar only while Household is on.
2. Modules supply their own pages, menu commands, test ids and log events. The page order stays fixed and the event list closed.
3. Switching Household on asks about accounts of type Other and can be deferred. A deferred account shows "Needs a choice" and is left out of imports and analysis until then.
4. With Household data from a newer Folio, Household is hidden with a note and the rest of the file works. Deleting an account that data mentions is refused.
5. Each module supplies APIs for other modules, and there is no other access. They are read-only and may have several endpoints. A call to a module that is not active returns a named reason instead of a value; the reasons are named codes, not HTTP numbers (Jeremy, 2026-12-29).
6. Where the work starts, on the open stack or after it merges, is decided when it is implemented.
7. With no budget open, only the app's own pages show: Overview, Accounts and Settings.
8. Overview is the hub, owned by the app, and modules can add cards to it. For now this is only a concept: the plan that builds the first card adds the way to register one.

## Open questions

None.
