# Plan: UI regression suite

| Field       | Value      |
| ----------- | ---------- |
| Status      | Approved   |
| Approved by | Jeremy     |
| Created     | 2026-11-11 |

## Goal

A small, fast suite that runs the real Folio app and checks it still works: first after dependency updates (did an update break the app, or change what it does on the network), then for UI regressions. It is free, runs on GitHub, and makes a new scenario cheap to add.

## Decisions

- **Driver:** Playwright, attached to the packaged release binary through the debugging pipe ([AD-16](../knowledge/architecture/09_09_stack_testing_packaging.md#ad-16-testing-and-drivability-without-a-network-port)). Domain scenarios run as plain Node tests with no window.
- **Platforms:** Windows and macOS run every kind of check. Linux runs only the privacy capture.
- **Cadence:** the full suite on Windows for every code pull request, and on macOS once a day and on demand.
- **Images:** compared pixel by pixel with baselines kept per operating system, at one window size and scale 1, in light and dark. Compact density comes later.
- **Test data:** `npm run fixtures` generates every `.folio` file in the current format. CSV files are written by hand, committed in `tests/fixtures/csv/`, and shared by the integration, end-to-end and manual tests. A test writes its own CSV only when the content depends on the run, such as today's date.
- **Old format versions:** files a release wrote are kept on the `folio-versions` branch and never regenerated. There are none until format version 1 is frozen. Saving them will be automated by the milestone that first needs it, which is not planned yet.
- **Flaky tests:** at most one automatic retry of the whole job. A flaky scenario is fixed or removed, never skipped.

## Scope

- In: test data and a testing guide, the end-to-end suite, screenshot comparison with a workflow that updates the baselines, Dependabot gating.
- Out: performance and stress testing ([research brief](../knowledge/research/performance-and-e2e-testing.md)), OS-level accessibility drivers, Linux and web suites.

## Milestones

In build order. The harness, the scenarios in `tests/e2e/` and both CI runs exist already; each milestone lists what is left.

### 1. Test data and testing guide

- Does:
  - `tests/README.md`, linked from the README: what each `.folio` and CSV fixture holds and what must happen with it, how to run each kind of test, how to add a fixture or a scenario, and manual walkthroughs as tables of steps and expected results.
  - New generated `.folio` files: a household with transactions in several months, categories and a transfer; and one with pending transactions, including an unresolved one.
  - New CSVs: one that partly repeats another file and continues it, and the five of the pending-transactions walkthrough.
  - End-to-end cover of that walkthrough from the same CSVs, extending the existing pending scenario.
  - CSV text inside integration and end-to-end tests moves to committed files. Unit tests keep their short inline text.
  - A rule in `project-standards.md`: a pull request that adds something a person can try adds its fixtures and its walkthrough to the guide.
- Acceptance criteria: a test fails when a fixture has no entry in the guide or the guide names one that does not exist; every generated file opens or fails as its definition says, which includes how many transactions, pending ones and transfers it holds; an end-to-end test gives every result in the pending-transactions walkthrough; no integration or end-to-end test holds CSV text whose content does not depend on the run; at least one automated test reads each committed CSV; a person can follow each walkthrough with only the guide.
- Verified by: CI, and Jeremy following the pending-transactions walkthrough.

### 2. Suite time

- Does: measure the suite on Windows and macOS, and agree a time limit for each.
- Acceptance criteria: the suite runs locally and on both in under its limit.
- Verified by: a green `ci.yml` run and a green `macos-daily.yml` run.

### 3. Screenshot comparison and baselines

- Does:
  - The comparer, reusing the captures of `npm run screens`. It allows a small difference per pixel and fails on the share of pixels that differ (0.1% worked in the spike). A failure uploads the actual, expected and difference images.
  - A manual workflow that regenerates the baselines on the matching runner and opens a pull request.
  - Baselines for the launch scenario in light and dark on each OS.
- Acceptance criteria: two consecutive runs have no pixel failures on each OS; a deliberate change fails with a difference image.
- Verified by: those two runs and one intentional failure shown in the pull request.

### 4. File and import scenarios

- Does: key screenshots for creating a file and importing a CSV. Scenarios that open each generated `.folio`, damaged ones included, come with the [app shell plan](app-shell-and-settings.md), milestone 3, because the app cannot open a file until then; they do not hold up milestones 5 and 6. From then on, scenarios start from a generated file instead of repeating setup.
- Acceptance criteria: each scenario passes on both OSes; adding a scenario takes a single file.
- Verified by: green CI.

### 5. Dialogs and focus

- Does: keyboard focus checks, with real key events where the platform allows, for the dialogs that have none (reset and import have them).
- Acceptance criteria: the focus check fails against a deliberately broken dialog.
- Verified by: the pull request's Windows run and the daily macOS run.

### 6. Dependabot gating

- Does: the suite and the privacy capture (AD-18) become required checks for the Electron and minor groups. The patch group's auto-merge keeps waiting on them.
- Acceptance criteria: a test Dependabot-style Electron update shows the check results on its pull request; the suite runs clean for two weeks before it becomes required.
- Verified by: the run history.

### 7. Versioned fixtures and migration chains

- Does:
  - A script that saves a release's files for `folio-versions`, run by hand when a format version is released until saving is automated: one with data in every part, and one for each set of modules that can be on, each with a description of what it holds.
  - A file on `main` that pins the branch's exact commit, and one command that fetches the files, locally and in CI.
  - A test that opens every stored file with the current app and compares it with its description. The container and each module have their own version and chain (AD-2), so the files cover each chain, and versions that differ between modules.
  - A fix: decoding asks for every part of a module before it migrates, so an older file would be refused with `partMissing` once a later version adds a part. Check parts after the migration, or against the file's own version.
  - The guide lists each file and the versions in it.
- Acceptance criteria: CI fails when the container's or a module's version is raised without a stored file of the version before, when a stored file is changed or removed, and when the files cannot be fetched; a file from before a module gained a part opens; every file opens with nothing lost, and saving and reopening it gives the same budget; a step that is made to fail gives `migrationFailed` and leaves the file as it was.
- Verified by: CI. Until a real version 2 exists, by a test-only module version with two steps through `decodeFolio`, and by calling `runMigrations` for the container, whose version cannot be injected.
- Needs: milestone 1, and format version 1 frozen ([setup and accounts plan](setup-and-accounts.md), decision 6). Jeremy first adds a ruleset that blocks force-pushes to and deletion of `folio-versions`, and adds the branch to `CLEANUP_PROTECTED_BRANCHES`.

## Requirements

- Privacy: every fixture is invented; nothing from a household statement enters the repository.
- Security: no new test hook in the app. Fixtures reach it the ways the harness already uses (AD-16).
- Logging: nothing new is logged; the smoke test keeps failing on an unexpected warning or error in the app log.

## Risks

- A required check that flakes blocks every Dependabot pull request, hence the two clean weeks in milestone 6.
- Hosted runners have no GPU and a small display, so screenshots only guard against changes between runs. A new Electron version or runner image may need new baselines.

## Open questions

- The time limit on each OS. [Jeremy, in milestone 2]
- Whether the suite is required for every pull request or only Dependabot's. [Jeremy, after milestone 6]
