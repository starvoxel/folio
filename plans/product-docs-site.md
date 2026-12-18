# Plan: Product docs site

| Field       | Value      |
| ----------- | ---------- |
| Status      | Draft      |
| Approved by | Pending    |
| Created     | 2026-12-18 |

## Goal

Move product documentation off `main` and publish it as a GitHub Pages site, with screenshots of the merged app taken from fixture data. `main` then holds code, plans and architecture only (Jeremy, 2026-12-18: product material should "live somewhere else all together to not clutter the main branch"). Work tracking (YouTrack or similar) is not part of this.

## Scope

- In: moving `knowledge/product/` to the orphan `docs` branch (Jeremy chose this over a separate repository or keeping PRDs on `main`, 2026-12-18); the local config and link changes that make `docs` the product-doc home; a static site built from `docs` and deployed to Pages; a preview of the site for each open pull request against `docs`; a workflow that captures screenshots of `main` from fixtures and proposes them as a pull request; fixing every link into `knowledge/product/`.
- Out: new user-guide content beyond a landing page and one example page (written later, per feature); per-PR review screenshots (PR 183 owns those, and they share the branch); a custom domain; versioned docs per release; work tracking.

## Approach

### Where things live

The orphan `docs` branch is set aside for PR 183's review screenshots (it does not exist yet; the first screenshot PR, or milestone 1 if it lands first, creates it) and is kept for ever by branch cleanup (`CLEANUP_PROTECTED_BRANCHES`, [02_02](../knowledge/architecture/02_02_repository_automation.md#branches-age-out)). It gains:

| Path on `docs`             | Holds                                                                      | Written by                 |
| -------------------------- | -------------------------------------------------------------------------- | -------------------------- |
| `product/`                 | The PRDs, moved from `knowledge/product/` with history kept by a plain add | Agents, via `skill/prd`    |
| `guide/`                   | User-facing pages (how to use Folio)                                       | Agents, per feature, later |
| `site/`                    | Generator config, theme, landing page                                      | This plan                  |
| `screenshots/main/`        | Screenshots of the merged app, replaced on each capture                    | The capture workflow only  |
| `screenshots/<pr-branch>/` | Review screenshots (PR 183), not published                                 | Agents, per PR             |

The site publishes `product/`, `guide/` and `screenshots/main/`; it excludes the per-PR folders.

### Agents still need the PRDs

Plans and `skill/prd` read and write PRDs. With them off `main`, an agent checks out the branch beside the repo: `ai-git worktree add ../folio-docs docs`, and `paths.product` in `.aiconfig.json` points there (`../folio-docs/product`), so `aif config paths.product` keeps answering. Changes to PRDs are commits on `docs` reviewed by PR against `docs`, like any other branch, never force-pushed. Whether `aif` accepts a path outside the repo is checked in milestone 1; if not, that is raised before going further (open question 2).

`engineering-document-types.md` and `global-knowledge-consumption.md` come from ai-foundation and name `{paths.product}` as the home, so they stay correct once the path moves. Only Folio's own text changes: `project-standards.md` (which points product requirements at `knowledge/product/`), README, PLANS.md, the eight plans and `01_introduction_and_goals.md` that link there. Links become site URLs.

### The site

A static generator builds `product/` and `guide/` Markdown as-is (the PRDs are plain Markdown tables with relative links, so no rewrite). Recommendation, pending a researcher brief in milestone 2: a Node-based generator (VitePress or Astro Starlight) so the docs use the repo's existing Node toolchain and lockfile policy instead of adding Python. Choosing the library goes to Jeremy (open question 1).

Pages serves one site per repository, so the built output goes to a generated orphan branch, `gh-pages`, and Pages serves that branch. The live site is its root; each open pull request against `docs` gets a preview under `pr-preview/<number>/`, so a reviewer opens the PR's version of the site from a link the workflow comments on the PR (Jeremy, 2026-12-18). Nobody edits `gh-pages` by hand; it is added to `CLEANUP_PROTECTED_BRANCHES`.

The site workflows live on `docs` under `.github/workflows/`, because `push` and `pull_request` events run the workflow files from the branch the event is on:

| Workflow           | On                                           | Does                                                                                         |
| ------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `docs-site.yml`    | push to `docs`, manual dispatch              | Builds and replaces the root of `gh-pages`, keeping `pr-preview/`                            |
| `docs-preview.yml` | pull request against `docs` opened or pushed | Builds with the preview base path, writes `pr-preview/<number>/`, comments the URL on the PR |
|                    | that pull request closed                     | Removes `pr-preview/<number>/`                                                               |

Previews run only for pull requests from branches in this repository, never from forks, so no outside code runs with write access. Whether an existing action does the preview part (writing and pruning the subfolder and posting the comment) or a short script does, is part of the researcher brief.

### Screenshots of the merged app

A separate Playwright config, `playwright.docs.config.ts`, runs scenes in `tests/docs-screens/`, reusing the end-to-end harness (`tests/e2e/support/launch-app.ts`) and the packaged app, as the regression suite does. Each scene opens a fixture budget (`npm run fixtures`, `tests/fixtures/`), navigates, waits for `window.__folio.settled()`, and captures the page in light and dark at one fixed window size and scale 1, matching the regression suite's settings ([regression-suite.md](regression-suite.md)). Captures are of the page only, not the OS window frame, so no file path or user name from the title bar appears.

`.github/workflows/docs-screens.yml` lives on `main`, since it builds the app. It runs on Windows (where the end-to-end job already runs), on manual dispatch and on a published release; not on every merge, so the site shows released behaviour and the runner cost stays low. It packages the app, runs the scenes, commits the PNGs to `screenshots/main/` on a new branch off `docs`, and opens a pull request against `docs`, so the new screenshots are reviewed in that PR's site preview before they go live. It opens the PR with the bot token `aif-open-pr.yml` already uses, because a pull request opened with `GITHUB_TOKEN` does not start the preview workflow.

### Architecture docs

`02_02_repository_automation.md` gains a section on the docs branch and the site, preview and capture workflows. Only `docs-screens.yml` lives on `main`, so it is the only new `key_files` entry; the section links to the two site workflows on `docs` by URL, and a change to them updates the section in the same PR against `docs` (staleness checking cannot see another branch). `09_09_stack_testing_packaging.md` gains the docs-screens test kind. The `docs` branch layout above is described in 02_02, not copied into the branch README.

## Milestones

### 1. Move the PRDs to `docs`

- Does: adds `product/` to `docs`, points `paths.product` at the worktree, removes `knowledge/product/` from `main`, rewrites every link into it, updates `project-standards.md`, and documents the worktree step in README and 02_02.
- Acceptance criteria: `aif config paths.product --abs` resolves to the worktree's `product/`; `grep -r knowledge/product` on `main` finds nothing; `skill/prd` writes to the new home in a dry run; `aif index architecture --check` passes.
- Verified by: the commands above, and a link check over the changed Markdown.

### 2. Build and deploy the site

- Does: researcher brief on the generator and the preview mechanism, Jeremy's choice, `site/` on `docs` with a landing page and the PRDs, `docs-site.yml`, and the `gh-pages` branch. Jeremy points Pages at `gh-pages` in repository settings.
- Acceptance criteria: a push to `docs` deploys; the site lists every PRD with working internal links; per-PR review screenshot folders are not served; the build fails on a broken internal link.
- Verified by: a deploy run and a link-check step in the build.

### 3. Preview each pull request

- Does: `docs-preview.yml`, the PR comment with the preview URL, and cleanup on close.
- Acceptance criteria: opening a PR against `docs` posts a working preview link within one run; pushing to the PR updates it; closing the PR removes the folder; a push to `docs` leaves open previews in place; a fork PR gets no preview.
- Verified by: a test PR opened, updated and closed, and a check of `gh-pages` after each step.

### 4. Capture screenshots of the merged app

- Does: `playwright.docs.config.ts`, scenes for every page in `PAGES` with a fixture budget, `docs-screens.yml`, and one guide page that embeds them.
- Acceptance criteria: a manual run opens a PR against `docs` with light and dark PNGs for each page under `screenshots/main/`, and that PR gets a preview; a run with no pixel change opens no PR; every image comes from fixture data.
- Verified by: two workflow runs and a review of the captured images in the preview.

## Requirements

- Security: the repository is public, so scenes load fixture data only and never a real `.folio` file; captures exclude the window frame. Workflows take the least permissions they need (`contents: write` to push `gh-pages` or the capture branch, `pull-requests: write` only to comment or open a PR), pin every action by SHA, and never build or deploy pull requests from forks. Previews are public like the site, so a PR against `docs` must meet the same fixture-only rule before it is opened. The site has no analytics or third-party scripts. `main`'s required checks are unchanged.
- Logging: the capture workflow logs each scene captured and the commit it made; app logs from the run go to the workflow artifact as in the end-to-end job, not to the site. Build failures name the broken link or file.

## Open questions

1. Generator: VitePress, Astro Starlight or another. Researcher brief in milestone 2; Jeremy decides.
2. Does `aif config` accept a `paths.product` outside the repository? If not: an ai-foundation change, or a `product/` symlink, or keeping a stub. Checked in milestone 1; Jeremy decides if it fails.
3. Capture trigger: release and manual only (proposed), or every merge to `main`. Jeremy.
4. Preview mechanism: an existing action or a short script for writing and pruning `pr-preview/<number>/`. Researcher brief in milestone 2; Jeremy decides if it adds a dependency.
5. Site visibility: Pages on a public repo is public, which suits product docs but publishes the PRDs' roadmap detail. Jeremy confirms.
