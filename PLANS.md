# Plans

What is planned or under way, at a glance. The detail lives in each linked plan.

## Sections

The code starts a pull request title (`[C-M2] …`) and names a milestone below.

| Code | Section                                                               | Covers                                                                                                        | Progress                                               |
| ---- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| E    | [Electron foundations](plans/electron-foundations.md)                 | Privacy capture in CI, save, lock and backups, menus and drops, test layers, web check, install               | Milestones 1 to 3 of 6 done                            |
| R    | [UI regression suite](plans/regression-suite.md)                      | Test data and testing guide, end-to-end scenarios, per-OS screenshot baselines, Dependabot gating             | Revision in review; harness and import scenarios built |
| S    | [Setup and accounts](plans/setup-and-accounts.md)                     | New file, the `.folio` format, accounts, category templates, setup dialog, Accounts page                      | Milestones 1 to 7 of 8 built                           |
| I    | [CSV import](plans/csv-import.md)                                     | Import pipeline, bank formats, preview, duplicates, suspicious flags                                          | Milestones 1 to 6 of 7 built                           |
| C    | [Categorization](plans/categorization.md)                             | Rules engine, category and line commands, Transactions page, Rules & categories page                          | Milestones 1 and 2 of 6 built                          |
| T    | [Transfers and savings](plans/transfers-and-savings.md)               | The classifier, pair suggestion and decisions, Transfers view                                                 | Milestones 1 to 5 of 6 built                           |
| M    | [Month-end review and locking](plans/month-end-review-and-locking.md) | Month state, both lock checks (AD-4), checklist, close, reopen, review queue, Close page                      | Not started                                            |
| A    | [Reporting](plans/reporting.md)                                       | Reporting and chart models, month breakdown, trends, drill-down                                               | Not started                                            |
| H    | [App shell and settings](plans/app-shell-and-settings.md)             | Undo, save state, start screen, Settings page, backups                                                        | Milestone 2 of 6 built                                 |
| N    | [Net worth](plans/net-worth.md)                                       | Balances, free-form entries, setup step, close integration, Net worth page                                    | Not started                                            |
| D    | [Product docs site](plans/product-docs-site.md)                       | Screenshots in PRs, a docs site with product pages and how-tos for finished features                          | Milestone 1 partly built                               |
| J    | [Module boundaries](plans/module-boundaries.md)                       | Protect files, add what a module brings only while it is on, read-only APIs as the only way between modules   | High priority, not started                             |
| L    | [Diagnostic logging](plans/logging.md)                                | Safe stack traces, log file, uncaught errors, private fields, unredacted switch, diagnostic details           | Milestones 1 to 6 of 7 done                            |
| O    | Design standard (plan not written yet)                                | One standard for colours, icons, type, spacing and messages, and a way to enforce it that costs agents little | Needs a plan                                           |
| K    | [Numbers beyond cents](plans/numbers-beyond-cents.md)                 | Rates, quantities, unit prices and projection maths for Investments and Retirement                            | Approved, not scheduled (see Later)                    |
| G    | [Architecture docs refresh](plans/architecture-docs-refresh.md)       | Diagrams and shorter text in every arc42 doc                                                                  | Done                                                   |
| F    | [Modular file foundation](plans/modular-file-foundation.md)           | Module manifest and carry rule, parts by module, account split, observations, module registry                 | Done                                                   |
| B    | [File purpose comments](plans/file-purpose-comments.md)               | A purpose comment on every source file, enforced by a lint rule                                               | Done                                                   |
| –    | [App scaffold](plans/app-scaffold.md)                                 | Workspace, `core`, `host-api`, renderer shell, hardened Electron app, tests, CI                               | Done                                                   |
| –    | [Layout foundation](plans/layout-foundation.md)                       | Form-factor profiles and width classes, with the desktop profile                                              | Done                                                   |

"Built" means merged, with the plan's closing records milestone still open. S-M6 and S-M7 also wait for their end-to-end scenarios (E-M4), and S-M7's transaction filters and Review button moved to C-M4. S, I, C, T, M, A, H and N are the features of the [product requirements](knowledge/product/month-end-review.md).

## Milestones, in build order

Unfinished milestones only. **Ready** can start now; **Waiting** needs the milestones under "Needs" first. Milestones of one section run in order, except E-M6, which waits for nothing, and R-M6, which comes before R-M1.

### High priority

These come before the features. J-M1 starts either on the open pull requests or after they merge; that is decided when it starts.

| #   | Milestone | What                                                | Status    | Needs | In parallel with |
| --- | --------- | --------------------------------------------------- | --------- | ----- | ---------------- |
| 1   | J-M1      | Protect files with a carried or switched-off module | **Ready** | –     | Side work only   |
| 2   | J-M2      | Part names per module                               | Waiting   | J-M1  | Side work only   |
| 3   | J-M3      | Active modules                                      | Waiting   | J-M2  | Side work only   |
| 4   | J-M4      | Household settings for every account                | Waiting   | J-M3  | Side work only   |
| 5   | J-M5      | Pages, menu commands and dialogs belong to modules  | Waiting   | J-M4  | Side work only   |
| 6   | J-M6      | Test ids and log events belong to modules           | Waiting   | J-M5  | Side work only   |
| 7   | J-M7      | Balances in the shared core                         | Waiting   | J-M6  | Side work only   |
| 8   | J-M8      | Module data is private                              | Waiting   | J-M7  | Side work only   |
| 9   | J-M9      | Module APIs and entry points                        | Waiting   | J-M8  | Side work only   |
| 10  | J-M10     | Layers in the core and one host surface             | Waiting   | J-M9  | Side work only   |
| 11  | J-M11     | Household by area                                   | Waiting   | J-M10 | Side work only   |

### Features

The top row is next once the high-priority work is done. Ready here means nothing else is missing.

| #   | Milestone | What                                    | Status    | Needs                                 | In parallel with                        |
| --- | --------- | --------------------------------------- | --------- | ------------------------------------- | --------------------------------------- |
| 1   | C-M3      | Rules in the import, provider rules     | **Ready** | –                                     | Side work only                          |
| 2   | C-M4      | Transactions page and detail panel      | Waiting   | C-M3                                  | Side work only                          |
| 3   | C-M5      | Rules & categories page                 | Waiting   | C-M4                                  | M, A, H, side work                      |
| 4   | C-M6      | Records and documents                   | Waiting   | C-M5                                  | M, A, H, side work                      |
| 5   | M-M1      | Month state and both lock checks        | Waiting   | C-M4                                  | C-M5, C-M6, side work                   |
| 6   | M-M2      | The checklist                           | Waiting   | M-M1                                  | C-M5, C-M6, side work                   |
| 7   | M-M3      | Close and its frozen results            | Waiting   | M-M2                                  | C-M5, C-M6, side work                   |
| 8   | M-M4      | Reopen, history and re-confirmation     | Waiting   | M-M3                                  | C-M5, C-M6, A-M1, A-M2, H-M1, side work |
| 9   | M-M5      | The review queue                        | Waiting   | M-M4                                  | C-M5, C-M6, A-M1, A-M2, H-M1, side work |
| 10  | M-M6      | Overview cards and the Close page       | Waiting   | M-M5                                  | C-M5, C-M6, A-M1, A-M2, H, side work    |
| 11  | M-M7      | Records and documents                   | Waiting   | M-M6                                  | C-M5, C-M6, A, H, side work             |
| 12  | A-M1      | The reporting model                     | Waiting   | M-M3                                  | C-M5, C-M6, M-M4 to M-M7, H, side work  |
| 13  | A-M2      | Chart models                            | Waiting   | A-M1                                  | C-M5, C-M6, M-M4 to M-M7, H, side work  |
| 14  | A-M3      | Overview totals and the month breakdown | Waiting   | A-M2, M-M6                            | C-M5, C-M6, M-M7, H, side work          |
| 15  | A-M4      | The trend views                         | Waiting   | A-M3                                  | C-M5, C-M6, M-M7, H, side work          |
| 16  | A-M5      | Drill-down to the Transactions page     | Waiting   | A-M4                                  | C-M5, C-M6, M-M7, H, side work          |
| 17  | A-M6      | Records and documents                   | Waiting   | A-M5                                  | C-M5, C-M6, M-M7, H, side work          |
| 18  | H-M1      | Undo and redo                           | Waiting   | M-M3                                  | C-M5, C-M6, M-M4 to M-M7, A, side work  |
| 19  | H-M3      | Start screen and navigation             | Waiting   | H-M1, M-M5, J-M5                      | C-M5, C-M6, M-M6, M-M7, A, side work    |
| 20  | H-M4      | The Settings page                       | Waiting   | H-M3                                  | C-M5, C-M6, M-M6, M-M7, A, side work    |
| 21  | H-M5      | Backups and the corrupt-file flow       | Waiting   | H-M4                                  | C-M5, C-M6, M-M6, M-M7, A, side work    |
| 22  | H-M6      | Records and documents                   | Waiting   | H-M5                                  | C-M5, C-M6, M-M6, M-M7, A, side work    |
| 23  | N-M1      | Balance calculation                     | Waiting   | S, I, C, T, M, A and H finished, J-M9 | Side work only                          |
| 24  | N-M2      | Free-form entries                       | Waiting   | N-M1                                  | Side work only                          |
| 25  | N-M3      | The Net worth setup step                | Waiting   | N-M2                                  | Side work only                          |
| 26  | N-M4      | Close integration                       | Waiting   | N-M3                                  | Side work only                          |
| 27  | N-M5      | The Net worth page                      | Waiting   | N-M4                                  | Side work only                          |
| 28  | N-M6      | Records and documents                   | Waiting   | N-M5                                  | Side work only                          |

### Side work

No feature before N waits for these, so any that is ready can fill a gap.

| #   | Milestone | What                                                                                  | Status                 | Needs                         | In parallel with                                |
| --- | --------- | ------------------------------------------------------------------------------------- | ---------------------- | ----------------------------- | ----------------------------------------------- |
| 1   | E-M4      | Test layers: domain scenarios, the early-attach test                                  | **Ready**              | –                             | Anything except E-M5 and S-M8                   |
| 2   | E-M6      | Household install experience                                                          | **Ready**              | –                             | Anything                                        |
| 3   | R-M6      | Test data and testing guide                                                           | Waiting                | I-M8 (PR 238), plan approval  | Anything outside R                              |
| 4   | R-M1      | Harness and launch scenario                                                           | Waiting                | R-M6                          | Anything outside R                              |
| 5   | R-M2      | Screenshot comparison and baselines                                                   | Waiting                | R-M1                          | Anything outside R                              |
| 6   | R-M3      | File and import scenarios                                                             | Waiting                | R-M2                          | Anything outside R                              |
| 7   | R-M4      | Dialogs and focus                                                                     | Waiting                | R-M3                          | Anything outside R                              |
| 8   | R-M5      | Dependabot gating                                                                     | Waiting                | R-M4                          | Anything outside R                              |
| 9   | R-M7      | Versioned fixtures and migration chains                                               | Waiting                | R-M6, format version 1 frozen | Anything outside R                              |
| 10  | S-M8      | Records and documents                                                                 | Waiting                | E-M4                          | Anything except N                               |
| 11  | I-M7      | Records and documents                                                                 | **Ready**              | –                             | Anything except N                               |
| 12  | T-M6      | Records and documents                                                                 | **Ready**              | –                             | Anything except N                               |
| 13  | E-M5      | Read-only web check of the Transactions and Reporting pages                           | Waiting                | E-M4, A-M3                    | C-M5, C-M6, M-M7, A-M4 to A-M6, H, N, side work |
| 14  | D-M1      | Screenshots in PRs: `npm run screens` is built, the script that publishes them is not | **Ready**              | –                             | Anything outside D                              |
| 15  | D-M2      | Site and knowledge base scaffold                                                      | Waiting                | D-M1                          | Anything outside D                              |
| 16  | D-M3      | Replace each finished v1 area's PRD with product docs                                 | Waiting                | D-M2, area plan `Done`        | Anything outside D                              |
| 17  | L-M7      | Save diagnostic details                                                               | Parked until asked for | –                             | Anything                                        |
| 18  | O plan    | Write the plan for the design standard                                                | **Ready**              | –                             | Anything                                        |

The design standard (O) has two goals: one document with the rules for colours, icons, type, spacing and messages, to follow wherever possible, and a way to enforce it that costs agents little, such as lint rules and tests that name the fix. Its sources are the [design notes](knowledge/product/month-end-review-design.md), [AD-15](knowledge/architecture/09_08_ui_and_structure.md#ad-15-the-design-system-is-fluent-ui-react-v9-behind-app-components) and "UI design" in [project-standards.md](project-standards.md#ui-design). The last area of D-M3 waits for it, because that deletes the design notes.

## Later

- Categorization: analyse example CSVs supplied by Jeremy and decide whether a richer engine than rules plus regular expressions is wanted.
- Budget targets and goals per category (version 2).
- PDF statement import, reusing the import preview step.
- Bulk tagging across categories.
- Printable month summary and CSV export.
- Optional file password and encryption.
- Opt-in online merchant lookup, after research on which service, if any.
- Linux desktop, best effort after Windows and macOS. Known so far: a `.deb` first, whose install script adds the AppArmor profile the Chromium sandbox needs on Ubuntu 24.04 and later; an AppImage only as a second format, because it runs without the sandbox there; a CI job that launches the package without `--no-sandbox`; and tests on X11, Wayland and real GPUs.
- Read-only web app, after the desktop core; the web check in the Electron foundations plan decides how much of the renderer carries over.
- Server backend for the budget data instead of a local file: opt-in and household-controlled.
- Phone app, not required.
- Performance and stress testing, a separate initiative. [knowledge/research/performance-and-e2e-testing.md](knowledge/research/performance-and-e2e-testing.md)
- Logging: age-sealed diagnostic details, per install, with a Settings toggle (an alternative to the in-memory buffer).
- Logging: boundary wrappers for third-party failures (`JSON.parse`, file reads, zip, schema) and a lint rule for `FolioError`.
- Localization of the text shown to people (messages already live in one module per area, as fixed sentences with simple parameters); not planned until there is a second language to ship.
- Logging: an "open logs folder" command and menu entries for "Save diagnostic details…", with the menu plan.
- CSV import: provider profiles people add as JSON files. Folio scans a `profiles` folder in the per-user app data folder (not the install folder, which updates replace and which can be read-only) at start, validates them with the same `loadProfileFiles` the bundled profiles use, lists invalid files with the reason in Settings instead of failing, and adds the valid ones to detection beside the bundled ones. A profile an account uses is copied into the budget file, which owns profiles (AD-11), so the file still opens the same on a machine without it. Needs a host call to list and read that folder. Format: [the profiles README](packages/core/src/modules/household/import/profiles/README.md).
- Numbers beyond cents: rates, quantities, unit prices and projection math for Investments and Retirement; Approved, must finish before either module's plan starts. [plans/numbers-beyond-cents.md](plans/numbers-beyond-cents.md)

## Not planned

- Direct bank connections, more than one currency, and two people editing the same file at once.
