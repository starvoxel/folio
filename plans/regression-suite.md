# Plan: UI regression suite

| Field       | Value                                                                                                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status      | Draft                                                                                                                                                                      |
| Approved by | Pending: revised 2026-12-31 (test data, testing guide, versioned fixtures for migrations, what is already built). The version before it was approved by Jeremy, 2026-12-02 |
| Created     | 2026-11-11                                                                                                                                                                 |

## Goal

A small, fast regression suite that runs the real Folio app and checks it still works. Its first job is to tell us whether a Dependabot update (Electron, React, Fluent UI, ECharts, TanStack, Playwright, GitHub Actions) broke the app or changed what it does on the network. Its longer-term job is UI regression testing with the same tools agents use to inspect the app. It must be free, run on GitHub, and make new scenarios cheap to add.

## Decisions so far

- Purpose: dependency-update breakage first, UI regressions later.
- Driver: Playwright, attached to the packaged release binary through Chromium's debugging pipe, with the `window.__folio` state hook and the debugging guard of [AD-16](../knowledge/architecture/09_09_stack_testing_packaging.md#ad-16-testing-and-drivability-without-a-network-port). Domain-level scenarios run as plain Node tests with no window.
- Images: pixel comparison against baselines kept per operating system, because fonts and rendering differ by OS. Electron pins Chromium, so baselines move only when Electron is updated.
- Platforms: Windows and macOS runners run every kind of check, end-to-end included. Linux runs only the privacy capture. Linux is not a v1 platform.
- Cadence: the full suite on Windows for every code pull request, and on macOS once a day and on demand. macOS stays daily because its hosted runners are unreliable; it runs at the time of day they have been most reliable (Jeremy, 2026-12-31).
- The repository is public, so hosted runners are free on all three OSes.
- Baseline images: one window size at scale 1, in light and dark; standard and compact (density) variants are added later (Jeremy, 2026-12-02).
- Test data has two sources (Jeremy, 2026-12-31): `npm run fixtures` generates every `.folio` file in the current format, and CSV files are written by hand, committed once in `tests/fixtures/csv/`, and reused by the integration, end-to-end and manual tests. A separate branch for them would be overkill: they are small, and should change in the same pull request as the tests that read them.
- Files of released format versions are kept too, and never regenerated, so every migration chain is tested from what that release really wrote. They live on a branch of their own, `folio-versions`, not on `main` (Jeremy, 2026-12-31). They extend the golden files of the [setup and accounts plan](setup-and-accounts.md), decision 6. There are none until version 1 is frozen.
- First scenarios: launch and main window; open or create a `.folio` file; import a provider CSV; dialogs and focus.

## What is already built

Other plans built part of this one. Checked on 2026-12-31:

| Part                                                                                         | State                                                                                                        |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Harness: start the packaged app, attach through the pipe, read state, stop                   | Built                                                                                                        |
| Scenarios: launch and every page, theme, saving, closing, menu, drops, CSV import, transfers | Built, in `tests/e2e/`                                                                                       |
| CI                                                                                           | The whole suite runs on Windows for each code pull request (`ci.yml`) and on macOS daily (`macos-daily.yml`) |
| `npm run screens`                                                                            | Captures light and dark screenshots for review; compares nothing                                             |
| `npm run fixtures`                                                                           | Writes nine `.folio` files, none with a transaction                                                          |
| Opening a `.folio` from the app                                                              | Not built; it comes with the [app shell plan](app-shell-and-settings.md), milestone 3                        |

## Scope

- In: test data and a testing guide, the end-to-end suite, per-OS screenshot comparison, a baseline-update workflow, CI workflows, Dependabot gating, and the rule that every Electron update runs the privacy capture (AD-18).
- Out: performance and stress testing (a separate initiative, see [the research brief](../knowledge/research/performance-and-e2e-testing.md)); OS-level accessibility drivers; Linux and web suites (later).

## Approach

### Harness

- Playwright projects under `tests/e2e/` (AD-14), outside the default unit and integration run. Each test starts the packaged release binary with `FOLIO_AUTOMATION=1`, attaches through the debugging pipe relayed by the test process, drives the app by role, name and test ID, reads state through the hook, and closes the app.
- A scenario is a short function: open a fixture, navigate, assert on the state JSON, optionally capture and compare a screenshot. Adding a scenario needs no new infrastructure.
- Input data comes from the two sources above. A test that needs a CSV uses a committed one; it writes its own only when the content depends on the run, such as today's date. The seeded household generator of the performance brief is for large files only.

### Display

- Windows and macOS hosted runners have a desktop session, so no extra setup. Whether macOS produces a real window on hosted runners was shown in the selection spike (it does, with a small display).

### Image comparison

- Capture at a fixed window size, scale and theme. Compare with a small per-pixel tolerance and a failure threshold on the share of differing pixels (the spike used 0.1% and two consecutive runs matched). On failure upload actual, expected and a diff.
- Baselines update through a manual workflow that regenerates images on the matching runner and opens a pull request, so changes are reviewed like code. Baselines change when Electron changes.

### CI

- `ci.yml` runs the full suite on Windows for every code pull request, and `macos-daily.yml` runs it on macOS daily and on demand. Actions are pinned to commit SHAs.
- The macOS run is scheduled for 00:23 UTC. Of 154 macOS jobs from 2026-11-16 to 2026-12-31, about one in five created between 00:00 and 12:00 UTC waited two minutes or more for a runner or never got one, against more than half between 12:00 and 18:00. GitHub started the old 05:23 schedule five to nine hours late in the last two weeks, mostly inside the bad hours; the new time leaves room for that. Few jobs ran between 03:00 and 12:00, so check the figures again after a few weeks.
- Dependabot: Electron updates arrive in their own group and run the full suite and the privacy capture before merge. The patch group keeps its auto-merge, which waits on the same required checks.
- Flakiness policy: no retries that hide a failure; at most one automatic retry of the whole job, and a flaky scenario is fixed or removed, never skipped.

## Milestones

Depends on the [app scaffold plan](app-scaffold.md), milestone 4 (the desktop app and its smoke test).

Milestone 6 is built first. It was added last, so the other numbers, which pull requests and other plans use, stay as they are.

### 1. Harness and launch scenario

- Does: the Playwright harness, app start and stop, and the first scenario (launch, main window renders, shell state is as expected).
- Left to do: the harness and scenario exist. Measure the suite on both, and agree the time below for it.
- Acceptance criteria: runs locally and on Windows and macOS CI in under the time agreed for each (see Open questions).
- Verified by: a green `ci.yml` run on a pull request and a green `macos-daily.yml` run.

### 2. Screenshot comparison and baselines

- Left to do: all of it. Reuse the captures of `npm run screens`. The baselines of the [Electron foundations plan](electron-foundations.md), milestone 4, moved here.
- Does: fixed capture settings, the comparer, artifacts on failure, the baseline-update workflow, and baselines for the launch scenario in light and dark on each OS.
- Acceptance criteria: two consecutive runs produce no pixel failures on each OS; a deliberate change fails with a diff artifact.
- Verified by: those two runs and one intentional failure shown in the pull request.

### 3. File and import scenarios

- Does: open or create a `.folio` file, and import a provider CSV, with assertions on state and key screenshots.
- Left to do: creating a file and importing are covered. Add the key screenshots. Opening each generated `.folio`, damaged ones included, waits for the app to open files and is added by that milestone (app shell, milestone 3), so it does not hold up milestones 4 and 5. Scenarios then start from a generated file instead of repeating setup.
- Acceptance criteria: each scenario passes on both OSes; adding a scenario takes a single file.
- Verified by: green CI.

### 4. Dialogs and focus

- Does: scenarios that open dialogs and check keyboard focus, using real key events where the platform allows.
- Left to do: the reset and import dialogs have focus checks. Cover the other dialogs, and add the deliberately broken one.
- Acceptance criteria: the focus assertion fails against a deliberately broken dialog, to show it can catch a regression.
- Verified by: the pull request's Windows run and the daily macOS run.

### 5. Dependabot gating

- Does: the suite and the privacy capture become required checks for the Electron group and the minor groups, and the patch group's auto-merge keeps waiting on them.
- Acceptance criteria: a test Dependabot-style Electron bump shows the check results on the pull request; the suite runs clean for two weeks before it becomes required.
- Verified by: the run history.

### 6. Test data and testing guide (built first)

- Does:
  - `tests/README.md`, the testing guide: what each `.folio` and CSV fixture holds and what must happen with it, how to run each kind of test, how to add a fixture or a scenario, and manual walkthroughs, each a table of steps and expected results. The README links to it.
  - New generated `.folio` files: a household with transactions in several months, categories and a transfer; and one with pending transactions, including an unresolved one.
  - New CSVs: one that partly repeats another file and continues it, and the five of the pending-transactions walkthrough (Jeremy, 2026-12-31).
  - End-to-end cover of that walkthrough, from the same CSVs, extending the existing pending scenario rather than repeating it. CSV text written inside integration and end-to-end tests moves to a committed file unless its content depends on the run; unit tests keep their short inline text.
- Acceptance criteria: a test fails when a fixture has no entry in the guide or the guide names one that does not exist; every generated file opens or fails as its definition says, which now includes how many transactions, pending ones and transfers it holds; an end-to-end test gives every result in the pending-transactions walkthrough; no integration or end-to-end test holds CSV text whose content does not depend on the run; the rule below is in `project-standards.md`; each committed CSV is read by at least one automated test; a person can follow each walkthrough with only the guide; all data is invented.
- Verified by: CI, and Jeremy following the pending-transactions walkthrough.
- Needs: CSV import milestone 8 (pending transactions, pull request 238).

From milestone 6 on, a pull request that adds something a person can try adds its fixtures and its walkthrough to the guide. Milestone 6 puts that rule in `project-standards.md`.

### 7. Versioned fixtures and migration chains (later)

- Does:
  - A script that saves the release's files when a format version is released, to be committed to `folio-versions`: one with data in every part, and one for each set of modules that can be on. Each has a description of what it holds beside it.
  - A file on `main` that pins the branch's exact commit, so a test run always reads the same files and adding a version is a reviewed change on `main`. One command fetches them, locally and in CI.
  - A test that opens every stored file with the current app and compares it with its description, so each chain runs from its oldest version to the newest. The container and each module have their own version and chain (AD-2), so the files cover each chain and versions that differ between modules.
  - The guide lists each file and the versions in it.
  - A fix for a gap found while planning: decoding asks for every part of a module before it migrates, so an older file would be refused with `partMissing` once a later version adds a part. Parts must be checked after the migration, or against the file's own version.
- Acceptance criteria: raising the container's or a module's version without a stored file of the version before fails CI, and so does changing or removing a stored file; when the files cannot be fetched CI fails, never skips; a file from before a module gained a part opens; every file opens with nothing lost, and saving and reopening it gives the same budget; a step that is made to fail gives `migrationFailed` and leaves the file as it was; the stored files are invented data.
- Verified by: CI. Until a real version 2 exists, by a test-only module version with two steps through `decodeFolio`, and by calling `runMigrations` for the container, whose version cannot be injected.
- Needs: milestone 6, and format version 1 frozen, after the core views ship (setup and accounts plan, decision 6).

## Requirements

- Privacy: every fixture is invented; nothing from a household statement enters the repository.
- Security: no new test hook in the app. Fixtures reach it the ways the harness already uses (AD-16).
- Logging: nothing new is logged; the smoke test keeps failing on an unexpected warning or error in the app log.

## Risks

- The stored files are on another branch, so a force-push or a deleted branch would lose them. Mitigation: a ruleset on `folio-versions` that blocks both, and the branch added to `CLEANUP_PROTECTED_BRANCHES`, beside `docs`, so the scheduled branch cleanup leaves it alone. Jeremy sets both when milestone 7 starts, because agents do not change repository settings.
- A required check that flakes blocks every Dependabot pull request. Mitigation: keep it out of the required set until it has run clean for two weeks.
- macOS and Windows runners have no GPU and a small display, so baselines come from a configuration unlike a real desktop. Mitigation: treat screenshots as regression guards between runs on the same runner image, not as proof of how the app looks on a user's machine; a runner-image update may require a baseline refresh.

## Open questions

- What time limit should the suite have on each OS? [Jeremy, in milestone 1, once it is measured] The first proposal, 90 seconds, was for a smoke subset that is no longer planned.
- Should the suite be a required check for all pull requests or only Dependabot's? [Jeremy, after milestone 5] Deferred by Jeremy, 2026-12-02, to after milestone 5.
