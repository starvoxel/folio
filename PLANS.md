# Plans

The high-level list of what is planned or under way. One line each; the detail lives in the linked plan. An idea that is not being done now still gets a line, so it is not forgotten.

## In progress

- Electron foundations (E): milestones 1 to 3 done (privacy capture, save, lock and backups, menus and file drops); 4 to 6 not started. [plans/electron-foundations.md](plans/electron-foundations.md)
- Setup and accounts: milestones 1 to 5 done (budget model and commands, the `.folio` container, create, open and save, category templates and copying, account data and the open budget); 6 (setup dialog) built and 7 (Accounts page) partly built: their end-to-end scenarios wait on Electron foundations milestone 4, and 7's transaction filters and Review hook moved to categorization milestone 4; 8 not started. [plans/setup-and-accounts.md](plans/setup-and-accounts.md)
- App shell and settings (H): milestone 2 (save state, autosave and the close prompt) built; the rest not started. [plans/app-shell-and-settings.md](plans/app-shell-and-settings.md)

## Planned, in build order

Row order is the build order; the row number is a permanent label, so a row added later takes the next number and sits where it belongs in the order. "Needs" names what must be finished first; "Plan status" is the status field in the plan file. A plan still Draft needs its Draft-to-Approved commit before work starts.

| #   | Item                                                                                                                                                                               | Plan status                 | Needs                                                                                                                                                                                                  | Plan                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 13  | Module boundaries (J), high priority: fix two defects that damage saved files, add what a module brings only while it is on, read-only APIs as the only way between modules        | Draft                       | Approval. Milestones 1 to 5 come before app shell milestone 3 (row 9), and 7 to 9 before net worth (row 10). Where it starts is decided then                                                           | [plans/module-boundaries.md](plans/module-boundaries.md)                       |
| 1   | Electron foundations (E): privacy capture in CI, save, lock and backups, menus and file drops, test layers, web check, install                                                     | Approved                    | Milestones 1 to 3 done, so the save host and the menu and drops gates are met; 4 to 6 have nothing outstanding                                                                                         | [plans/electron-foundations.md](plans/electron-foundations.md)                 |
| 2   | UI regression suite (R): end-to-end scenarios, per-OS screenshot baselines, Dependabot gating                                                                                      | Approved                    | Nothing outstanding for milestones 1, 2, 4 and 5. Milestone 3 needs setup and accounts milestones 2, 3 and 6 and the CSV fixtures                                                                      | [plans/regression-suite.md](plans/regression-suite.md)                         |
| 3   | Setup and accounts (S): new file, accounts, category templates, setup dialog, Accounts page, the `.folio` format (AD-2)                                                            | Approved                    | Milestones 1 to 5: done. 6 built, 7 partly built; their end-to-end scenarios need Electron foundations milestone 4, and the last step of 6 and the filters of 7 need CSV import (row 4). 8 not started | [plans/setup-and-accounts.md](plans/setup-and-accounts.md)                     |
| 4   | CSV import (I): pipeline, provider profiles, preview, duplicates, flags, CSV fixtures, pending transactions                                                                        | Approved; milestone 8 Draft | Milestones 1 to 4: setup milestones 1 and 2. Milestone 5 on: setup milestone 3 and Electron foundations milestones 2 and 3                                                                             | [plans/csv-import.md](plans/csv-import.md)                                     |
| 5   | Categorization (C): rules engine, category and line commands, import seam, Transactions page, Rules & categories page                                                              | Approved                    | Setup milestones 1 and 2 and CSV import milestone 3 for 1 to 3; setup milestone 3 and CSV import milestone 6 for the pages                                                                             | [plans/categorization.md](plans/categorization.md)                             |
| 6   | Transfers and savings (T): the classifier, pair suggestion and commands, import matching, Transfers view                                                                           | Approved                    | Setup milestone 1, CSV import milestone 3, categorization milestone 2; milestone 5 needs setup milestone 3.                                                                                            | [plans/transfers-and-savings.md](plans/transfers-and-savings.md)               |
| 7   | Month-end review and locking (M): month state, the lock guard and its second check in the domain types (AD-4, milestone 1), checklist, close, reopen, review queue, Overview cards | Approved                    | Transfers milestones 1 and 3, categorization milestones 2 and 4, CSV import milestone 3, setup milestone 3.                                                                                            | [plans/month-end-review-and-locking.md](plans/month-end-review-and-locking.md) |
| 8   | Reporting (A): reporting model, chart models, month breakdown, trend views, drill-down                                                                                             | Approved                    | Transfers milestone 1, month-end milestones 1 to 3 and 6, categorization milestone 4.                                                                                                                  | [plans/reporting.md](plans/reporting.md)                                       |
| 9   | App shell and settings (H), including backups and undo: undo and redo, save state, start screen, Settings page, backups                                                            | Approved                    | Milestone 2 built. Others: setup milestone 3, month-end milestone 3                                                                                                                                    | [plans/app-shell-and-settings.md](plans/app-shell-and-settings.md)             |
| 10  | Net worth (N): balances, free-form entries, setup step, close integration, Net worth page                                                                                          | Approved                    | Rows 3 to 9; month-end milestones 2 to 4 and 6, CSV import milestone 3, reporting milestone 2                                                                                                          | [plans/net-worth.md](plans/net-worth.md)                                       |
| 11  | Product docs site (D): screenshots in PRs, PRDs and a knowledge base on the `docs` branch, a Pages site                                                                            | Approved                    | PR 183 (screenshot rule) for milestone 1; otherwise nothing                                                                                                                                            | [plans/product-docs-site.md](plans/product-docs-site.md)                       |
| 12  | Architecture docs refresh (G): diagrams and shorter text in every arc42 doc                                                                                                        | Approved                    | PR 219                                                                                                                                                                                                 | [plans/architecture-docs-refresh.md](plans/architecture-docs-refresh.md)       |

Rows 3 to 10 are the product features from the [product requirements](knowledge/product/month-end-review.md); C to H are listed in priority order. Rows 1 and 2 can run in parallel; row 2 only waits for 3 and 4 at its milestone 3.

Not blocking, pick up any time: diagnostic logging milestone 7, save diagnostic details (raw details kept in memory, saved only by the person). Approved 2026-11-24, not started; the plan has a start-here list. [plans/logging.md](plans/logging.md)

## Done

- File purpose comments (B): a purpose comment under the header of every non-test source file, enforced by the `folio/file-purpose` lint rule. [plans/file-purpose-comments.md](plans/file-purpose-comments.md)
- Modular file foundation (F): module manifest and the carry rule, parts grouped by module, the account split and owners, observations, the module registry and layout, the setup rework, records and docs. [plans/modular-file-foundation.md](plans/modular-file-foundation.md)
- Diagnostic logging (L), milestones 1 to 6: safe stack traces, a log file, uncaught errors, `FolioError` and private fields, masked third-party messages, line ids and the developer-only unredacted switch, plus `npm run dev` and a `.env` file. [plans/logging.md](plans/logging.md)
- App scaffold: workspace, `core`, `host-api` with a mock, renderer shell, hardened Electron app, four kinds of test, and CI. [plans/app-scaffold.md](plans/app-scaffold.md)
- Layout foundation: form-factor profiles and width classes, with the desktop profile. [plans/layout-foundation.md](plans/layout-foundation.md)

## Later

- Categorization: analyse example CSVs supplied by Jeremy and decide whether a richer engine than rules plus regular expressions is wanted.
- Budget targets and goals per category (version 2).
- PDF statement import, reusing the import preview step.
- Bulk tagging across categories.
- Printable month summary and CSV export.
- Optional file password and encryption.
- Opt-in online merchant lookup, after research on which service, if any.
- Linux desktop, best effort after Windows and macOS.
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
