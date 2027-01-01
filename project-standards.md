# Project standards: Folio

Folio's implementation conventions. ai-foundation loads this file after the general standards it resolves from `.aiconfig.json`, and where they disagree this file wins. It holds only what is specific to Folio. Language and stack conventions (TypeScript, React, Electron and their tooling) belong in ai-foundation and are not repeated or overridden here.

Rules that have another owner are not repeated here: the stack and pinned versions (`package.json` and the lockfile, [02_01_stack.md](knowledge/architecture/02_01_stack.md)), architecture decisions such as package boundaries and design-system isolation (each enforced by its own architecture check, [09_architecture_decisions.md](knowledge/architecture/09_architecture_decisions.md)), product requirements such as menus (`knowledge/product/`), and generic language rules (the ai-foundation standards).

---

## Testing

These replace the test structure and naming in the ai-foundation standards.

### Kinds

A test's kind is decided by the most expensive resource it touches, not by how much code it covers.

| Kind         | Rule                                                                                                                                                                                                                                                     | Where                                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Unit         | One process, same result every run. No real file system, network, Electron or browser engine; time comes from the injected `Clock`. A simulated DOM is allowed for component tests. Several real modules may work together if everything stays in memory | `*.test.ts` next to the code it tests, anywhere outside the folders below (`*.test.tsx` for component tests) |
| Integration  | One machine: real temporary folders on disk, the real host adapter, a real browser engine for the renderer, loopback                                                                                                                                     | `tests/integration/`                                                                                         |
| Architecture | Structural rules of the codebase itself (fitness functions)                                                                                                                                                                                              | `tests/architecture/`                                                                                        |
| End-to-end   | The packaged app in a real window, driven by automation                                                                                                                                                                                                  | `tests/e2e/`                                                                                                 |

- Property-based, snapshot and sample-file tests are techniques, not kinds. They go wherever their resources put them, usually unit. Product rules such as "a locked month never changes" are ordinary unit or integration tests.
- Performance and stress testing are a separate initiative, not kinds of this setup.
- Tagging tests across kinds is not used yet.

### Layout

- Each kind runs on its own with its own command, and one command runs everything. CI runs the architecture tests first, then unit and integration tests in parallel, then end-to-end.
- Unit tests are colocated as `{module}.test.ts`, or `{module}.test.tsx` for component tests (AD-14 gives the reasons). The other kinds live under `tests/<kind>/`.
- Unit tests never import Electron, the end-to-end driver or the host adapters. Enforced by the architecture checks. The no-file-system and no-network rule is checked in review.

### Naming

Tests are named in three levels: `describe` the subject, `describe` the condition, `it` the expected result.

- Subject: the member under test (`parseAmount`, `ClosePage`). For architecture tests, the artefact being checked (`sourceFiles`, `packageImports`).
- Condition: the input, state or scope, as a noun phrase (`emptyInput`, `lockedMonth`, `coreAssembly`). Use `defaultState` when there is none.
- Expected result: a present-tense verb phrase (`returnsNoLines`, `throwsRangeError`, `importsNothingFromNode`).

Test files are named `{module}.test.ts`, and end-to-end files `{feature}.e2e.ts`. An architecture test enforces the three-level shape; review checks the wording.

### What a test checks

- A test checks a rule that stays true when a value changes, never the value itself. Copying a table of defaults, labels or messages into an assertion makes every deliberate change fail a test.
- Tests use the named constants (see Code).

---

## Comments

These add a size limit to the ai-foundation rule "explain why, not what".

- A comment records what the code cannot show: a constraint, a decision or a trap. Never restate the code or a name.
- Never justify a convention in the comment where it is used. A constant's comment says what it holds, not "named once so a typo cannot compile"; that reason is implicit.
- A `//` block is at most 3 lines, a JSDoc description at most 4, and a tag description at most 2. `folio/max-comment-lines` enforces it.
- Every non-test source file has a purpose comment: one `/** */` block of 1 to 3 lines on line 9, right under the file header, with a blank line before and after it. It says what the file holds and, where useful, why it is a separate file. It never repeats the JSDoc of the file's main export. This replaces the "encouraged" in `javascript_base`. Test files and `.d.ts` files are exempt, and `folio/file-purpose` enforces it.
- Longer explanations belong in the arc42 section or standard that owns the topic. Link to it.
- The `concise-comments` skill covers how to write them; `unslop` covers wording.

---

## Code

- **Named constants.** A string that names a kind, code, reason or failure is defined once as a named constant (`typescript_base` says how), and code, messages and tests use it, never the literal.
- **Maps, not chains.** Dispatch that picks a handler per kind uses a map from kind to function, typed so every kind needs an entry (`{ [K in Kind]: Handler }`), not a `switch` or `if` chain; a new kind is one entry. The same goes for closed lists of fixed outputs such as log lines and messages: one map that the tests read. A plain exhaustive `switch` stays for narrowing a union inside one function (`typescript_base`).
- **Modules register themselves.** Everything a module adds (parts, commands, change kinds, checks, screens, settings, text) is registered from its own `modules/<name>/register.ts` through the module host. No other file lists modules or imports one, except the startup lists; a new kind of thing to add is a new method on the host. See `knowledge/architecture/05_02_modules.md`.
- **No catch-all arguments.** Data that only some commands or callers need is not added to a shared context object. What a command needs to know about accounts, categories or other budget content is read from the model; anything else is an explicit argument of the one function that needs it.
- **Extract on the second use.** The same block appearing twice, not merely a similar one, becomes a helper at once.
- **Text shown to people** lives in one module per area as fixed sentences with simple parameters, never assembled inside logic, so it can be translated later. It repeats nothing from a file, such as a name, amount or path.

---

## Architecture docs

How to write the arc42 docs in `knowledge/architecture/`.

- **One home per fact, by arc42 section.** What the app is built from goes in section 5, what happens in order in 6, where it runs in 7, a rule that cuts across blocks in 8, and why it was chosen in 9, which holds decisions only.
- **Diagram first.** Show steps, interactions and relationships as a Mermaid diagram that answers one question in about 12 nodes or fewer, and do not repeat it in prose. A lookup table or a folder tree needs no diagram.
- **The right kind of diagram.** Use the UML diagram that fits, where Mermaid supports it: sequence for calls between parts over time, state for a lifecycle, class for types and how they relate. Use an entity-relationship diagram for stored records, and a flowchart for decisions, pipelines and dependencies.
- **Mark what is planned:** dashed lines in a flowchart, words in every other kind, where a dashed line already means something else. Planned means a milestone in a `plans/<name>.md` file. An idea under "Later" in PLANS.md has no timeline, so the docs do not mention it; it may appear only as a reason for a decision already made.
- **Keep** decisions with their reasons, consequences, rejected alternatives and revisit triggers; traps and limits the code does not make obvious; security and privacy rules; requirement ids; and what is built and what is planned.
- **Leave out** walk-throughs of functions, fields and constants (`key_files` leads to them), text another doc owns (link to it), the history of how something was tried, and who decided something or when (plans and git history have that).

---

## UI design

Rules for what screens under `packages/renderer/` show. The app components named here live in `packages/renderer/src/ui/fluent/`; why they exist is in [AD-15: The design system is Fluent UI React v9](knowledge/architecture/09_08_ui_and_structure.md#ad-15-the-design-system-is-fluent-ui-react-v9-behind-app-components), and how buttons and tables are built in [08.06 UI and layouts](knowledge/architecture/08_06_ui_layouts.md#the-design-system).

- **Every button carries an icon.** Where a well-known icon says it alone, on an action repeated on every row of a list (pencil for edit, trash for delete), the button is icon-only (`IconButton`), and its tooltip is its accessible name and names the item ("Edit Everyday chequing"). Every other button keeps its label with the icon beside it (`ActionButton`, which requires one): an icon alone would misread there, as an arrow or X does for Next or Close, and a confirmation's risky choice keeps its word.
- **One look per button job.** Add, Save, Cancel, Close, Back, Next, Finish and Delete are `ActionButton` with a `kind`, which fixes the appearance and icon; Delete is the red danger style. The one variation is `emphasis="attention"` (_Blue outline for minor attention_, below). No button is styled at its call site; a new shared job is a new `kind`.
- **One filled button per view.** In setup it is Next, or Finish on the last step; Add and Save are outlined with their icon, as everywhere (_Buttons_ in AD-15).
- **Blue outline for minor attention.** A button inside a subsection that needs minor attention may use `emphasis="attention"`: outlined in blue, never filled, so the view's filled button still stands out most. It is opt-in per use, not the look of a job: Add on setup's account step has it, other Adds do not.
- **Lists of entered items** use `ItemTable`: defined columns (detail such as the bank as a smaller second line, amounts aligned to the end) and pencil and trash buttons at the end of each row. Edit refills the form below, swaps Add for Save plus Cancel, and marks the row being edited with a badge and selected background; Save runs the same checks as Add.
- **Choices that need explaining** are `ChoiceGroup` choices with a `description`, shown as cards: the name in large text, the description smaller beneath.
- **A long view is split into titled parts.** Each is a `DividedSection`, set apart by a line and space. One that nobody must act on, such as a summary, may be `collapsible` and starts open; a choice, or the reason a button is off, never sits in a part that can be closed.
- **A warning is joined to what it is about.** When it explains a table or a list, both go in one `WarningPanel`. `WarningBanner` is for a warning that stands alone.
- **Errors sit where they apply.** A refusal shows under the field it is about, not as a message for the whole form. A banner carries an icon (`ErrorBanner`).
- **Things line up.** Labelled-value lists share one label width (`DetailList`), so values start at the same place. Form fields sit in `FieldGrid` columns, and a short value such as an amount gets a short box (`TextField` `width="short"`). Repeated lines keep fixed columns, so boxes on every line have the same width (`EditableCheckList`).

---

## Workflow

- The human's working agreement: one pull request per plan milestone, stacked on the one it depends on, and the independent review runs before the pull request is opened.
- Pull request titles for plan work are `[<code>-M<n>] <imperative summary>`, for example `[S-M6] Build the fixture script and setup dialog`, so a milestone is easy to find and sort. Work with no plan milestone has no prefix. The codes are in [PLANS.md](PLANS.md); a new plan takes the next free letter and records it there.

- **Screenshots of UI changes.** A pull request that changes what the user sees (anything rendered from `packages/renderer/`, or a menu, dialog or window from `apps/desktop/src/main/`) fills the template's Screenshots section: one labelled screenshot per state it touches (empty, loading, error, populated, and disabled, hover or focus where relevant), each in light and dark. A refactor with identical output writes "No UI change".
  - The repository is public: capture only fixture or sample data (`npm run fixtures`, `tests/fixtures/`), never real financial data, and no real file path or user name.
  - Capture by driving the packaged app with the Playwright end-to-end harness (`tests/e2e/support/launch-app.ts`) and `page.screenshot`, as `tests/e2e/smoke.e2e.ts` does. The default theme preference, system, follows `prefers-color-scheme`, so `page.emulateMedia({ colorScheme: 'dark' })` should switch to dark; it is not yet confirmed over the harness's debugging-pipe connection, so check `data-theme` on the root element reads `dark` before capturing, and choose Dark in the app's settings if it does not.
  - Hosting: agents cannot upload images to GitHub, so they commit the PNGs to `screenshots/<pr-branch>/<file>.png` on the long-lived `docs` branch and the PR body embeds `https://raw.githubusercontent.com/starvoxel/folio/docs/screenshots/<pr-branch>/<file>.png`; a `/` in `<pr-branch>` is just a subfolder. If `docs` does not exist yet, create it as an orphan (`ai-git switch --orphan docs`); otherwise add a normal commit on top, never a force-push. Screenshot commits under `screenshots/<pr-branch>/` are pushed straight to `docs` with no pull request, a human-approved exception to "Land Work Through a Branch and PR" ([git workflow](.claude/rules/engineering-git-workflow.md)) that covers nothing else on `docs`. `main` is never a `<pr-branch>` folder: `screenshots/main/` is reserved for the product docs site's own captures. `docs` is never merged into `main`, and branch cleanup keeps it ([Branches age out](knowledge/architecture/02_02_repository_automation.md#branches-age-out)). People may drag images into the PR instead.
