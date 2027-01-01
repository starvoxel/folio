# Plan: Modular file foundation

| Field       | Value                                                         |
| ----------- | ------------------------------------------------------------- |
| Status      | Done (milestones 1 to 7)                                      |
| Approved by | Jeremy, 2026-12-02, scope extended and re-approved 2026-12-02 |
| Created     | 2026-11-29                                                    |

## Goal

Folio is a set of modules that share one file, each usable alone and each able to feed the others. Household fund management and net worth are the first two. Investment tracking and a retirement calculator come later, with cross-module features such as a TFSA, FHSA and RRSP room calculator, a retirement budget from current household spending, and retirement savings goals against actual contributions. This plan makes the file and the domain model ready for that now, while the format is still a draft and a change costs no migration.

## Scope

- In: the module manifest and per-module versions; parts grouped by module; carrying a module this app does not know; the account split into a shared core and household settings, with an `owners` list; the shared dated-observation record; the module registry, the enabled-modules setting and its commands; the close participant interface (types only); the folder layout of `core` and the architecture check on module dependencies; amendments to AD-2, AD-3, AD-4, AD-11 and AD-14; the Product structure section of the PRD.
- Out: a people record and any UI for owners (an `owners` list holds bare ids and stays empty); the investments and retirement modules; the cross-module features above (ideas only, listed in the PRD); rule tables such as yearly contribution limits; assumption sets for projections; splitting a long part by year; the new-file module choice and the module toggles in Settings (the [setup plan](setup-and-accounts.md) milestone 6 and the [app shell plan](app-shell-and-settings.md) milestone 4 build them on the commands from here).

## Approach

Decisions are AD-1 (the file is a document in memory), AD-2 (the container), AD-3 (one classifier asking owning areas through narrow interfaces), AD-4 (commands and the lock guard), AD-11 (file versus machine settings) and AD-14 (package layout). Each is amended in the last milestone; none is replaced. Affected arc42 sections: 03, 04, 09.

### What exists today

Checked on 2026-11-29 for milestones 1 and 2, and extended on 2026-12-02 after setup milestones 3 to 5 landed. Those five milestones are done, so the pieces below are built and this plan reopens them.

| Built                                                                                                                                             | Where                                                                                    | Change here                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| One flat part registry: `settings`, `accounts`, `categories`, and carried `transactions`, `rules`, `months`, `networth`, `audit`                  | `file/parts.ts`                                                                          | Each part gains a module; file names become `<module>/<part>`                                       |
| A manifest with one `formatVersion`, `appVersion` and a checksum per part; `newerFormat` refuses the whole file                                   | `file/manifest.ts`, `codec.ts`                                                           | A `modules` map with a version each; a newer module is carried, not refused                         |
| One `Account` with household fields (`provider`, `includeInAnalysis`, `transferTreatment`)                                                        | `budget/account.ts`                                                                      | Split into a shared account and household settings; `owners` added                                  |
| `BudgetModel` with settings, accounts and categories                                                                                              | `budget/model.ts`                                                                        | Renamed and regrouped by module                                                                     |
| One migration chain, the part schemas, the model checks and the failure codes                                                                     | `file/migrations.ts`, `part-schemas.ts`, `model-checks.ts`, `failures.ts`                | A chain and schemas per module; the checks and failures gain the module name                        |
| `summary.json` at the zip root, built from the model                                                                                              | `file/codec.ts`                                                                          | Stays at the root; the shared core and each module contribute its fields                            |
| File settings (`name`, `createdOn`, `setup`) in one `settings` part                                                                               | `budget/model.ts`, `part-schemas.ts`                                                     | These and `enabledModules` become the shared settings; a module's own settings live in its own part |
| The file session (create, open, save, close), the category templates and Copy from an existing file, and account management with the balance rule | `file/` session code, `budget/` templates and account commands (setup milestones 3 to 5) | Rewritten over the account split, the registry and the grouped parts (milestone 6)                  |
| Investment account types (`rrsp`, `tfsa`, `resp`, `otherInvestment`) with a savings default                                                       | `budget/account.ts` and its tests, the codec tests                                       | Removed: investments are net worth entries, not accounts (milestone 3)                              |
| Commands, change sets, the lock guard                                                                                                             | `commands/`                                                                              | Unchanged; module commands register in the same map                                                 |

### Design

1. _A shared core and modules._ The shared core is always on: the file's settings, accounts, owners, observations, the calendar of months and their open or closed state, and the audit log. Modules add to it and never replace it. Household owns categories, transactions, rules, provider profiles and the frozen results of a closed month. Net worth owns free-form assets and debts and its snapshots. The shared core never imports a module.
2. _The file declares its modules._ The manifest's `modules` map lists each module present with its version. Which modules are switched on is household data and lives in the shared settings (AD-11), so a file can hold a module's data while the module is off.
3. _Parts are grouped by module._ Zip entries become `shared/accounts.json`, `household/transactions.jsonl`, and so on, and every registry entry names its module. One registry per module is composed into the list that encode, decode, the manifest and the fixtures walk, so a new module is one registry and nothing else.
4. _An unknown module is carried, not refused._ `newerFormat` stays for the container itself (the zip layout and manifest shape). A module this app does not know, or knows only in an older version, is validated as generic JSON within the existing size limits, kept unread, checksummed and written back as it was, and its pages and close items do not appear. An app that cannot read a module never changes it. Migrations are one chain per module, so one module's change never touches another's.
5. _Accounts are shared; household settings hang off them._ The shared account is `id`, `name`, `type`, `owners` and `archivePeriods`. `provider`, `includeInAnalysis` and `transferTreatment` move to a household part keyed by account id, so an account exists with no household module. `owners` is a list of `Id<'Person'>`: empty means the household, two ids make a joint account. No people record exists yet; adding one later is an additive part, and the migration gives each id already in use a placeholder name.
6. _One shared observation record._ A dated value for a subject (an account or a net worth entry): an `id`, `subject`, `date`, `value` as `Money`, `source` (`imported`, `confirmed` or `entered`) and an optional note. It is one JSONL part. The CSV known balance (I1.17), a net worth valuation and, later, an investment's market value are all observations, so no module invents its own balance list. Nothing writes observations in this plan except tests.
7. _Modules talk through published interfaces._ A module publishes read-only functions in one file (household: month-end balances, average monthly spending, savings per period; later, contributions by account and year). A consumer declares which interfaces it uses as optional and falls back to manual entry when the module is off. Nothing imports another module's other files, and an architecture check fails it. This is AD-3's rule for areas, applied to modules.
8. _One close for every enabled module._ A month has one state (open, closed, needing re-confirmation) in the shared calendar, with its history and note. Closing asks each enabled module through a `CloseParticipant` (the checklist items it adds, and `freeze(month)`) and each module stores its own frozen figures in its own part, keyed by month. The lock guard refuses a change to any module's data in a closed month. Reopen is one guarded action. With only net worth on, close confirms balances and nothing else.
9. _Switching a module on or off is a command._ Switching on creates empty parts if absent and adds its close items to open months only. Switching off hides its pages and close items and keeps its data; closed months keep what they were frozen with.
10. _Sharing has a test and a gate._ The test, the promotion rule and the catalogue of shared kinds (id, extension rule, reference rule) are in AD-2; adding a kind is an AD amendment, so the shared core cannot quietly grow.
11. _Identity is separate from location._ Ids are global and typed (`Id<'Account'>`), never prefixed by module, and records refer to each other by id only. Moving a record's home from a module to the shared core changes where it is stored, not any reference to it.
12. _One reference rule._ A module declares which shared ids it references, in its registry. Deleting a shared record is refused while any module refers to it, a carried module included (milestone 2 does this for accounts by scanning); archiving is always allowed. Which kinds the rule applies to is the catalogue's last column.
13. _The code is laid out the same way._ `core/src/shared/` (accounts, observations, settings, calendar), `core/src/modules/household/` and `core/src/modules/networth/`, beside the existing `domain/`, `commands/`, `file/` and `support/`. dependency-cruiser rules fail a module that imports another module's internals or the shared core importing a module.

## Milestones

Depends on: [setup and accounts](setup-and-accounts.md) milestones 1 to 5 (done; reopened here). Setup milestone 6 and later were written against this plan (now done), because the new-file flow and the Accounts page are written against the account model and registry changed here. The pure milestones here need no host.

### 1. Module manifest and the carry rule (done)

- Does: the `modules` map in the manifest, per-module versions and migration chains, the carry rule for an unknown module or a newer module version, and the failure codes for what is still refused.
- Acceptance criteria: a file with a module this app does not know opens, the known modules work, and saving writes the unknown module back byte for byte with a valid checksum; a newer container version still gives `newerFormat`; a module whose version is newer than the app's is carried and reported by name only; a damaged unknown module fails the checksum like any part; no migration of one module runs on another.
- Verified by: unit tests on generated files and a property test (decode then encode returns the carried parts unchanged).

### 2. Parts grouped by module (done)

- Does: a registry per module composed into the one list, the `<module>/<part>` file names, the module on every part, and the rule that deleting an account is refused while any carried module part mentions its id.
- Acceptance criteria: the same model gives the same bytes on every machine (determinism holds); every part belongs to exactly one module; a file with a module opens in an app that has it and in one that carries it; deleting an account an unknown module refers to is refused with a message naming the module.
- Verified by: unit tests, and byte-for-byte round-trip checks on files the tests generate. The fixture script is built by setup and accounts milestone 6.

### 3. The account split and owners (done)

- Does: the shared account with `owners`, the household account settings keyed by account id, the existing account commands and rules (`isIncludedInMonth`, can-delete, type defaults) rewritten over the split, the investment account types (`rrsp`, `tfsa`, `resp`, `otherInvestment`) and their savings default removed because investments are net worth entries, and the schema changes.
- Acceptance criteria: an account exists and archives with no household settings; a joint account lists two owners; an owner id that no record explains is accepted and kept; every existing account test still passes against the split, unchanged in meaning, except the tests of the removed investment types, which are deleted with them and not weakened; no account type or default refers to an investment; household-only fields cannot be set from the shared core.
- Verified by: unit tests and the command-then-inverse property test from setup milestone 1.

### 4. Observations (done)

- Does: the observation record, its JSONL part and schema in the shared core, queries (latest at or before a date for a subject, all for a subject), and a command to add and remove one with month tags and inverses.
- Acceptance criteria: the latest-at-or-before query returns the right value across sources; a later observation does not change an earlier lookup; a locked-month stub refuses a change; a damaged line loses only that line (AD-2).
- Verified by: unit tests and a round trip through the codec.

### 5. The module registry, enable and disable, and the layout (done)

- Does: the module registry in `core`, `enabledModules` in the shared settings with its commands, the `CloseParticipant` and published-interface types, the declared references of design 12, the regrouped folders, the dependency rules, and a test-only fixture module (not shipped) that extends accounts, references them, writes observations, takes part in close and is carried by a build that does not register it.
- Acceptance criteria: the fixture module works with no change to the shared core or to either shipped module; deleting a shared record any module references is refused; a file with only net worth enabled has no household part and opens; enabling a module creates its empty parts; disabling keeps its data and a later enable restores it; the dependency rules fail a deliberate cross-module import and a shared-core import of a module (checked by a test that adds one).
- Verified by: unit tests and the architecture run.

### 6. Rework of setup milestones 3 to 5 (done)

- Does: the file session, the category templates and Copy from an existing file, account management and the balance rule rewritten over the account split, the module registry and the grouped parts of milestones 1 to 5, with the new-file step choosing which modules to enable carried to setup milestone 6.
- Acceptance criteria: every acceptance criterion of setup milestones 3 to 5 still passes, unchanged in meaning; a file created, saved and reopened keeps its modules, owners and carried parts byte for byte; an account with transactions cannot be deleted, only archived; the existing end-to-end open and save scenarios pass.
- Verified by: the existing unit, integration and end-to-end suites, rewritten over the new shapes and not weakened.

### 7. Records and documents (done)

- Does: AD-2 (including the catalogue of shared kinds), AD-3, AD-4, AD-11 and AD-14 amended, the arc42 `key_files`, the PRD's Product structure section, and the setup, month-end, net worth and app shell plans updated to the shapes above.
- Acceptance criteria: all checks and test kinds pass; `aif index architecture --check` is valid.
- Verified by: CI.

## Requirements

- Security: carried data is untrusted input; it is validated as JSON within the existing size and entry limits and never evaluated; a module name in a manifest is matched against a pattern before it becomes a path inside the zip.
- Privacy: a module name and version and the app's own ids may appear in a log (the message standard of AD-10 already allows ids); no part content, account name, description, amount or other personal information does.
- Logging: open logs the modules and versions found at Info; a carried module logs its name at Warn once per open; a refused delete of a shared record logs the kind, the id and the module name at Info.
- Reliability: a failure at any step of decode or migration leaves the file as it was.

## Risks

- This reopens built, tested code. Mitigation: the account tests are kept and rewritten, not weakened; the format is a draft, so no household file needs a migration.
- An older app that carries a module cannot see references into its data, so it could delete a record another module needs. Mitigation: the account-delete rule above; archive stays always allowed, and other deletions are refused while a carried part mentions the id.
- Interfaces between modules can grow into hidden coupling. Mitigation: one published file per module and an architecture check, so a new dependency shows up as a diff in that file.

## Decisions

Answered by Jeremy:

1. Net worth must be usable with no household module; that is the long-term goal.
2. Joint accounts are supported: an account has a list of owners, with no shares.
3. People are bare ids for now, with no people part; moving to a record with details later is a small additive migration. ADs may be amended for this vision.
4. One close covers every enabled module.
5. A module can be switched on at any time; switching it off hides it and keeps its data.
6. The full foundation is built now, before the format freezes.
7. The PRD gets a Product structure section only; the area documents are not restructured.
8. A record kind moves into the shared core when a second module needs it, not before. The catalogue of shared kinds is in AD-2, and a change to it is an AD amendment.
9. Free-form net worth entries (a house, a car, and investments such as an RRSP or TFSA) are a separate list in the net worth module, not accounts, so they carry none of the account rules (types, archive periods, transfers). Observations point at an account or an entry by id. The data is expected to be used across modules: when Investments needs a record such as an investment holding, the entry kind becomes a shared kind by the promotion rule of decision 8 (a migration, ids unchanged), and household references it lightly by id for transfers.

Made while building, for review:

10. The starting balance stays on the shared account in milestone 3 (Design 5 lists only `id`, `name`, `type`, `owners` and `archivePeriods`): it describes the account, not a module, and observations only arrive in milestone 4. Household settings are absent for an account in a file without Household, so `snapshotAccountSettings` leaves that account out and a month-close consumer must read absence as no household treatment.
11. Observations are a shared, non-carried JSONL part, so one damaged line loses only that line. The subject is not validated: account and entry ids look alike at runtime and entries belong to another module. Deleting an account removes its observations. An observation may carry any past date (an old statement); one dated in a closed month is refused like any change to it, so the month is reopened first. The file source is `imported`, not `csv`, so other import kinds need no new source.
12. Refusing to remove an observation that another module's record cites (AD-2) is not built. Milestone 5 did not extend the reference rule to observation ids: only accounts are referenceable (`REFERENCEABLE_KIND`), and nothing but tests writes observations. It lands with the first module that cites an observation, which adds `observation` to that list and a check in `removeObservation` and the account-delete cascade. Removing one that a carried module mentions is refused since [module boundaries](module-boundaries.md) milestone 1.
13. `account-balance.ts` and `observation.ts` each rank sources and break ties differently (first listed wins there, later added here). When the balance moves onto observations, keep one table and one tie rule and say so, so no old result silently reverses.
14. A module's data a build has no typed field for lives in `BudgetModel.moduleParts`, keyed by module and part name, so a registered module needs no change to the model; shipped modules keep typed fields. A module is written when it is enabled or any of its parts differs from empty, so disabling never loses data and a file never lists an unused module. `createBudget` enables both shipped modules by default; the new-file choice arrives in setup milestone 6.
15. Household's own references (transactions to accounts) are not declared yet: its transactions part is still carried, and `accountHasTransactions` plus the carried scan cover it. A part of a registered module that is also carried by this build is the one case where its content cannot be scanned for ids.
16. Enabling a module that this build registers but the file carries (a newer version) is refused, and so are its commands, until the app can read that version ([module boundaries](module-boundaries.md), milestone 1).
17. The rework of setup milestones 3 to 5 happened as each earlier milestone changed a shape (session, templates, copy, accounts and the balance rule moved with them), so milestone 6 adds the check that was missing: an integration test saves a file with a joint account and a module this build does not know back byte for byte. The new-file choice of modules stays with setup milestone 6.
18. The record amendments (AD-2 with the catalogue, AD-3, AD-4, AD-11) and the Product structure section were written when the plan was approved; milestone 7 checked them against what was built and corrected the one difference (observation removal is not yet refused), added the AD-14 module rules, and confirmed the dependent plans name the shapes.
