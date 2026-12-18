# Plan: Product docs site

| Field       | Value      |
| ----------- | ---------- |
| Status      | Draft      |
| Approved by | Pending    |
| Created     | 2026-12-18 |

## Goal

Move product documentation off `main` and publish it as a GitHub Pages site, with screenshots of the merged app taken from fixture data. `main` then holds code, plans and architecture only (Jeremy, 2026-12-18: product material should "live somewhere else all together to not clutter the main branch"). Work tracking (YouTrack or similar) is not part of this.

## Scope

- In: moving `knowledge/product/` to the orphan `docs` branch; the local rule and config changes that make `docs` the product-doc home; a static site built from `docs` and deployed to Pages; a workflow that captures screenshots of `main` from fixtures and adds them to the site; fixing every link into `knowledge/product/`.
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

Deployment uses the official Pages actions (`actions/upload-pages-artifact`, `actions/deploy-pages`), pinned by SHA like every other workflow. A workflow on `main` (`.github/workflows/docs-site.yml`) checks out `docs`, builds and deploys on: a push to `docs`, a call from the capture workflow, and manual dispatch. Workflow files must live on the default branch to run on a schedule or dispatch, so the workflow sits on `main` while the content sits on `docs`.

### Screenshots of the merged app

A separate Playwright config, `playwright.docs.config.ts`, runs scenes in `tests/docs-screens/`, reusing the end-to-end harness (`tests/e2e/support/launch-app.ts`) and the packaged app, as the regression suite does. Each scene opens a fixture budget (`npm run fixtures`, `tests/fixtures/`), navigates, waits for `window.__folio.settled()`, and captures the page in light and dark at one fixed window size and scale 1, matching the regression suite's settings ([regression-suite.md](regression-suite.md)). Captures are of the page only, not the OS window frame, so no file path or user name from the title bar appears.

`.github/workflows/docs-screens.yml` runs on Windows (where the end-to-end job already runs), on manual dispatch and on a published release; not on every merge, so the site shows released behaviour and the runner cost stays low. It packages the app, runs the scenes, commits the PNGs to `screenshots/main/` on `docs` as one commit, then calls the site workflow directly, because a push made with `GITHUB_TOKEN` does not start other workflows.

### Architecture docs

`02_02_repository_automation.md` gains a section on the docs branch, the two workflows and their `key_files`. `09_09_stack_testing_packaging.md` gains the docs-screens test kind. The `docs` branch layout above is described in 02_02, not copied into the branch README.

## Milestones

### 1. Move the PRDs to `docs`

- Does: adds `product/` to `docs`, points `paths.product` at the worktree, removes `knowledge/product/` from `main`, rewrites every link into it, updates `project-standards.md`, and documents the worktree step in README and 02_02.
- Acceptance criteria: `aif config paths.product --abs` resolves to the worktree's `product/`; `grep -r knowledge/product` on `main` finds nothing; `skill/prd` writes to the new home in a dry run; `aif index architecture --check` passes.
- Verified by: the commands above, and a link check over the changed Markdown.

### 2. Build and deploy the site

- Does: researcher brief on the generator, Jeremy's choice, `site/` on `docs` with a landing page and the PRDs, and `docs-site.yml` on `main`. Turns on Pages with the Actions source (Jeremy, in repository settings).
- Acceptance criteria: a push to `docs` deploys; the site lists every PRD with working internal links; per-PR screenshot folders are not served; the build fails on a broken internal link.
- Verified by: a deploy run and a link-check step in the build.

### 3. Capture screenshots of the merged app

- Does: `playwright.docs.config.ts`, scenes for every page in `PAGES` with a fixture budget, `docs-screens.yml`, and one guide page that embeds them.
- Acceptance criteria: a manual run commits light and dark PNGs for each page to `screenshots/main/` and redeploys the site; a second run with no UI change produces a commit only if pixels changed; every image comes from fixture data.
- Verified by: two workflow runs and a review of the captured images.

## Requirements

- Security: the repository is public, so scenes load fixture data only and never a real `.folio` file; captures exclude the window frame. Workflows take the least permissions they need (`contents: write` only for the capture job's push to `docs`; `pages: write` and `id-token: write` only for deploy), pin every action by SHA, and run only on `main`'s workflow files, never on PR code from forks. The site has no analytics or third-party scripts. `main`'s required checks are unchanged.
- Logging: the capture workflow logs each scene captured and the commit it made; app logs from the run go to the workflow artifact as in the end-to-end job, not to the site. Build failures name the broken link or file.

## Open questions

1. Generator: VitePress, Astro Starlight or another. Researcher brief in milestone 2; Jeremy decides.
2. Does `aif config` accept a `paths.product` outside the repository? If not: an ai-foundation change, or a `product/` symlink, or keeping a stub. Checked in milestone 1; Jeremy decides if it fails.
3. Capture trigger: release and manual only (proposed), or every merge to `main`. Jeremy.
4. Site visibility: Pages on a public repo is public, which suits product docs but publishes the PRDs' roadmap detail. Jeremy confirms.
