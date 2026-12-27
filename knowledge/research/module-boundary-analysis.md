# Module boundaries: architecture analysis

- _Date:_ 2026-12-26
- _Requested by:_ Jeremy
- _Code analysed:_ the head of PR #223 (`e094c98`), which contains the whole open stack (#208 to #223). `main` had 10 commits the stack lacked, all merges of the lower PRs and their fixes; they were not analysed.
- _Question:_ which systems are still wired directly to each other, and what belongs to a module but is not split out and added only when that module starts or is switched on?
- _Status:_ analysis only. The decisions at the end were answered on 2026-12-26 and 2026-12-27; they and the work are in the [module boundaries plan](../../plans/module-boundaries.md).

_Measured_ means a throwaway test or a real build ran it on this code. _Read_ means it follows from the source.

## Short answer

The module host did its job for registration: outside the two startup lists and the core's public index, no shared file imports a module's folder. Three gaps remain.

1. **Nothing is added when a module is switched on.** Every module is registered at app start, and each place that uses the registry must remember to check whether the module is on. Most do not. This causes real defects, two of which damage saved data.
2. **The model and the `@folio/core` index bypass the boundary.** Any code can read `model.transactions` or import a household function, and no check sees it.
3. **Several lists are still shared.** Menu commands, pages, test ids, log events, the import dialog's state and the save batching all name household things in shared files. They are what the commands were before they were split.

Fix 1 first, before the app can open files (app shell milestone 3) or switch modules (milestone 4). Until then its worst effects cannot be reached from the UI.

## How it fits together now

```mermaid
flowchart TB
  subgraph shell["Shared code"]
    ui["Renderer shell: app, screens, setup, accounts, session"]
    core["Core: commands, file, budget, shared"]
    host["host-api, desktop main and preload"]
  end
  subgraph lists["Startup lists"]
    uireg["UI_REGISTRY"]
    reg["SHIPPED_REGISTRY"]
  end
  hhui["Household UI"]
  hh["Household core"]
  nw["Net worth"]
  uireg --> hhui & nw
  reg --> hh & nw
  ui -->|"12 files import it directly"| uireg
  core -->|"codec, createBudget"| reg
  hhui --> hh
  ui -.->|"leak: balance, transactions"| hh
  ui -.->|"leak: import state, commands, test ids"| hhui
  host -.->|"leak: importCsv, transfer events"| hhui
  nw -.->|"unchecked: model fields, UI imports"| hh
```

Dotted lines are dependencies no check catches.

## Finding 1. "On" is not one thing

A module is in one of four states: not in this build, off, on, or carried (the file holds a newer version, kept unread). The code has `settings.enabledModules`, `carriedModules` and the registry, and each caller combines them itself.

| Where a module takes part                                | Checks that it is on?       | Source                                                     |
| -------------------------------------------------------- | --------------------------- | ---------------------------------------------------------- |
| Settings sections, account cards, setup screens          | Yes                         | `settings-page.tsx`, `account-detail.tsx`, `setup-draft.ts` |
| Close items, published functions                         | Yes, nothing uses them yet  | `file/module-registry.ts`                                  |
| Commands                                                 | **No**                      | `commands/apply-command.ts:108`                            |
| Its part in adding and editing accounts                  | **No**                      | `commands/apply-command.ts:212`, `:257`                    |
| Account facts and list columns                           | **No**                      | `account-view.ts:116`, `accounts-content.tsx:52`           |
| Account form fields                                      | **No**                      | `account-form.tsx:74`                                      |
| Dialogs, and the file drops they listen to               | **No**                      | `app.tsx:204`                                              |
| Pages                                                    | **No**, the page checks     | `page-router.tsx:32`, `transactions-page.tsx:36`           |
| Menu and top bar commands                                | **No** (#221)               | `menu-commands.ts:74`                                      |
| Log events for refused commands | **No** | `budget-document.ts:129` |

What that does, all _measured_:

| #   | Severity | Defect                                                                                                                                                                                                                                                                                          | Reachable today                                      |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1a  | High | **Edits to a carried module are lost.** Household commands are accepted on a file whose Household is a newer version. The save writes the carried bytes back and drops the edit (`codec.ts:234`) without an error. An added category was gone after save and reopen; an account added this way kept no household settings | No: Open is not in the UI yet |
| 1b  | High | **Deleting an account can make the file unreadable.** With Household carried, the delete is accepted, because the app passes an empty stand-in for the scan of carried modules (`document-controller.ts:107`). The newer app then refuses the whole file: its household settings name an account that is gone | No: Open is not in the UI yet |
| 1c  | Medium   | **A command of a module that is off is accepted** and changes its data                                                                                                                                                                                                                          | Not found from a screen                              |
| 1d  | Medium   | **Household cannot be used after a late switch-on.** Enabling adds only the Income category. Accounts that already exist get no household settings, cannot be imported into, and an edit that supplies the settings is refused (`noHouseholdSettings`)                                            | No: no switch in the UI yet                          |
| 1e  | Medium | **A declared reference to a typed part is never found**, because `modulesReferencing` looks only in `moduleParts` (`module-registry.ts:246`) | No: no module declares one |
| 1f  | Low      | **With Household off its account facts and form fields still show**                                                                                                                                                                                                                             | Yes                                                  |

## Finding 2. The model and the index are side doors

- _The model is flat._ Each module merges its fields straight into `BudgetModel`, and they are never optional. Any planner or screen can read them, and the types claim they exist when the module is off, carried or not in the build. _Measured:_ a net worth file reading `model.transactions` passes the type check and every boundary rule. The same merging puts household's audit fields, `amount` and `categories`, in one shared namespace.
- _`@folio/core` re-exports all of Household_ (125 lines of names in `exports.ts`). Two shared areas use that:
  - The Accounts page gets its balance, coverage and "can delete" answers from Household (`accountActivity`, `accountDetail` in `account-view.ts`). In a build without Household it throws (_measured_). Net worth needs the same balance with Household off.
  - The save encoder splits up `model.transactions` by name (`save-encoder.ts:136`), so another module's long list would get no batching.
- _The UI halves have no rule at all._ `module-imports-only-published-files-of-others` covers only `packages/core`. _Measured:_ net worth's UI can import Household's `register.ts`.
- _There are two ways to publish, and neither is used._ The boundary rule expects a `published.ts` file; the host has `publish()`, whose function is typed `unknown`. Net worth will be the first to need one.
- _Every process ships every module._ `preload.cjs` (541 KB) and `main.cjs` (627 KB) contain household code (_measured_), because both import from the one index. #218 covers the size; separate entry points would also fix the boundary.

## Finding 3. Shared lists that name one module

| Shared place                                                                                                      | What is Household's in it                                                                                | Belongs in                                                                             |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `app/app-state.ts`                                                                                                | `importRequest`, `openImport`, `closeImport`, and the "is a dialog open" rule                            | The module; the shell keeps only "module dialog X is open, with this request"          |
| `app/menu-commands.ts`, `app/app.tsx`, `MenuCommand` in `host-api`, the preload's list                            | `importCsv`: four files to edit for one command, plus its test id                                                         | `host.addMenuCommand`, with its label, icon and "available when"                       |
| `app/pages.ts`                                                                                                    | Titles and icons of Transactions, Rules & categories and Net worth. A page with no screen stays in the navigation | `host.addPage` with title, icon and position; the shell keeps the order                |
| `app/test-ids.ts`                                                                                                 | Import, transfers, profiles, thresholds, categories, and the provider and analysis ids of the account form | One `test-ids.ts` per module, merged at startup                                        |
| `host-api.ts`, `ipc-requests.ts`, `file-event-log.ts`                                                             | Three transfer events, each defined, validated and worded in shared files                                | One event file per module, listed once by the host. The list must stay closed, for privacy |
| `apps/desktop/src/main/dropped-files.ts:53`                                                                       | Only `.csv` drops are accepted                                                                           | File types that modules register. Low priority                                         |
| `budget/model.ts`                                                                                                 | The type of the shared settings is called `HouseholdSettings`                                            | Rename to `BudgetSettings`                                                             |

## Finding 4. Direct links between shared systems

- _The registry is a global in practice._ 09.04 says it "is passed to whoever needs it, so there is no global state". In the renderer, 12 files import `UI_REGISTRY`, one reading it when the file loads (`accounts-content.tsx:52`). In the core, `codec.ts` and `create-budget.ts` import `startup.ts`, so the file format depends on every module. A test cannot run a screen with other modules, and nothing can change when a module is switched on.
- _Core folders depend on each other both ways,_ mostly through types: `file` with `commands`, `budget` and `module-host`; `commands` with `budget` and `module-host`; `budget` with `module-host` and `shared`; `domain` with `support`. The circular-import rule works per file, so it does not see this. One cause is `file/module-registry.ts`, which is about modules, not files. Moving it is not enough: `file/parts.ts` and the command types also need the module types, so those need a folder of their own at the bottom.
- _Modules reach into the shell's internals._ Household's UI imports 15 shell files besides the module host and the Fluent wrappers, among them `app-state`, `setup-draft`, `budget-document` and `open-budget`. The module host should be the one surface it needs.
- _Part names are global in the file._ Household owns `preferences`, `rules` and `transfers`, so no other module may use those names (`module-registry.ts:102`). A file whose carried module uses one is refused whole (`codec.ts:515`). Naming a part by module and name costs nothing while the format is a draft, and a migration later.
- _The core speaks for modules._ When any module holds records of an account, the refusal is `hasTransactions` (`apply-command.ts:330`), shown as "This account has transactions". Net worth would get the wrong message.

## Finding 5. Inside Household

Household is 6,600 of the core's 11,700 non-test lines and seven systems. The import seam (`import-seams.ts`) and the per-area command files are the right pattern. What still crosses:

- `household-preferences.ts` and `preference-commands.ts` hold import's profiles and thresholds and transfers' window together, so preferences and import depend on each other.
- `rules` imports `import/header-matching.ts` for text folding, which belongs in `support/`.
- `transaction.ts` takes `SuspiciousCode` from `import`, so the base record depends on one of its producers.
- `changes.ts` lists every area's change kinds, as the command list did before it was split.

## What is right and should stay

- Modules register themselves through one host; the core's commands and each module's are composed, never listed.
- Reading a file uses every module in the build, on or off, and unknown modules are carried byte for byte.
- `classify.ts` takes its answers through narrow interfaces (AD-3).
- `HostApi` is the one door to the system, and Fluent is contained under `ui/fluent/`.

## Recommended shape

```mermaid
flowchart LR
  build["Module registry: every module in the build"] --> codec["Codec: reads and writes files"]
  build --> active["Active modules: worked out from the open budget"]
  file["Enabled and carried modules"] --> active
  active --> run["Commands, account hooks, close"]
  active --> ui["Pages, commands, dialogs, facts, fields"]
  active --> life["Start on open or switch-on, stop on close or switch-off"]
```

One function works out the active modules from the registry, the enabled list and the carried modules. Everything except the codec reads that, through the command context in the core and a hook in the renderer. No caller filters. A module's `start` returns its `stop`, so listeners such as the file drops exist only while it is on.

Three things must **not** follow "on":

- _Applying and auditing changes._ Undo may reach back past a switch-off.
- _Clean-up and guards for accounts._ A module that is off still holds data, so deleting an account must still remove its settings or be refused.
- _File schemas, migrations and checks._ A module that is off is still read and saved.

A carried module takes part in none of them; only its bytes and the reference scan count.

## Suggested order

Each step is one PR and leaves the app working.

| Step | Work | Fixes | Size |
| --- | --- | --- | --- |
| 1 | Refuse commands of a module that is off or carried, with a code of its own. Leave carried modules out of the account hooks. Refuse switching one on. Connect the carried scan, and let declared references read typed parts | 1a, 1b, 1c, 1e | S |
| 2 | Name parts in the file by module and name, while the format is a draft | 4 | S |
| 3 | Active modules in the core and the renderer, passed and never imported. Switching on fills in settings for existing accounts. A module words its own reason for holding an account | 1d, 1f, 4 | M |
| 4 | Pages, menu commands and dialog state move into the modules; `automation.ts` reports the pages shown | 3, #221 | M |
| 5 | Test ids and log events move into the modules | 3 | S |
| 6 | Balance and coverage move to `shared/`, and modules add their posted amounts through the host. Uses one rule for ranking sources (#116) | 2 | M |
| 7 | Each module's model fields go under its own name, reached by a function that returns nothing when the module is off or carried. The save encoder batches any long part | 2 | L |
| 8 | One entry point per module in place of the shared index, with one typed way to publish (decision 4) and the rule that UI modules may not import each other | 2, #218 | M |
| 9 | Module types and registry get their own folder. Boundary rules: shared code may not import a module's entry point, core folders are layered, modules import only the host surface | 4, and keeps the rest true | M |
| 10 | Split Household's preferences and changes by area. Rename `HouseholdSettings` | 5 | S |

Steps 1 to 4 should land before app shell milestone 3, which adds Open and already requires that a module shows its navigation items only while it is on. Steps 6 to 8 should land before net worth, which would otherwise be built on the side doors. The `.csv` drop filter is left alone until a second module takes files.

**Loading a module's code only when it is switched on** (`import()`) is possible: `decodeFolio` is already asynchronous and the content security policy allows the app's own scripts. I would leave it until after step 8. It saves some startup work, not yet measured, and does nothing for the coupling. Step 8 is what makes it a small change.

## Decisions needed

1. **Accounts of type Other when Household is switched on late.** Other has no default for month-end analysis (S1.4), so filling in settings cannot cover it. Recommended: leave those accounts without settings, let an edit create them, and ask on the Accounts page.
2. **Four recorded choices would change.** 09.04 fixes the menu commands as one list, the pages and their order (H1.4), the log events as one list, and one `test-ids.ts`. Recommended: keep the page order fixed and the event list closed in the host, but let each module supply its own entries.
3. **Import in the command bar.** H1.5 (a must) says the bar always offers Import. Hiding it with Household off changes the requirement. Recommended: change H1.5 to "while Household is on".
4. **One way to publish between modules.** Recommended: drop the untyped `publish()` and have the module's `published.ts` export typed functions that return nothing when it is off.
