# Plan: Product docs site

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Approved           |
| Approved by | Jeremy, 2026-12-18 |
| Created     | 2026-12-18         |

## Goal

Give Folio's developers (Jeremy and agents) two things, in this order (Jeremy, 2026-12-18):

1. Screenshots in pull requests: an easy, repeatable way for an agent to capture the UI states a PR touches from fixture data and show them directly in the PR body.
2. A place to read product docs: the PRDs and a new knowledge base (KB: FAQs, how to enable a feature, what a feature should look like), written for understanding the product from a usability standpoint, kept off `main` on the orphan `docs` branch, and published as a GitHub Pages site with a sidebar and search.

## Scope

- In: a capture command for PR screenshots; creating the `docs` branch; moving `knowledge/product/` to `docs/prd/`; a `kb/` section with a page template; the Pages site; fixing every link into `knowledge/product/`.
- Out: automatic screenshot capture in CI (a follow-up once the [UI regression suite](regression-suite.md) has its screenshot comparison, which does the hard part); per-PR site previews (doc PRs are reviewed as rendered Markdown on GitHub, and UI review uses PR images); writing the KB content itself (Jeremy will dispatch doc-writing branches once milestone 3 lands); work tracking.

Decided with Jeremy, 2026-12-18: readers are the team, and the site being public with the repository is fine; PR images and doc images are kept separate; agents capture PR images by hand for now; doc PRs target `docs` and get his review like code; the site exists before the doc-writing branches start.

## Approach

### Screenshots in PRs

PR 183 sets the rule (`project-standards.md`, Workflow): which PRs need screenshots, which states, light and dark, fixture data only, and hosting at `screenshots/<pr-branch>/` on `docs`, embedded by raw URL. This plan makes the rule cheap to follow; it does not restate it.

- A capture command, `npm run screens`, with its own Playwright config (`playwright.screens.config.ts`) and scenes in `tests/screens/`. A scene opens a fixture, reaches one state, waits for `window.__folio.settled()`, and captures light and dark at one fixed size and scale 1 (the regression suite's settings). Agents add a scene for a state their PR touches; scenes stay as the catalog a later CI job reuses.
- Where it runs: agents work in Linux cloud containers. The first step of milestone 1 checks whether the packaged app runs there under `xvfb` (the privacy capture already does this in CI, `.github/workflows/privacy-capture.yml`). If not, scenes drive the renderer in a browser with the mock host, as `tests/integration/support/mock-app/` does; menus and native dialogs then can't be captured that way, which the rule's fallback (dragging images into the PR) covers.
- A small script commits the PNGs to `screenshots/<pr-branch>/` on `docs` with `ai-git` and pushes them straight to `docs`, with no pull request (Jeremy, 2026-12-18; only PRD and KB changes go through PRs against `docs`), then prints the Markdown to paste into the PR's Screenshots section. Pure parts (paths, Markdown) stay apart from the git calls.
- Dark mode over the harness connection is unconfirmed (PR 183); milestone 1 confirms `data-theme` reads `dark`.

### The `docs` branch

Orphan, kept for ever by branch cleanup (`CLEANUP_PROTECTED_BRANCHES`, [02_02](../knowledge/architecture/02_02_repository_automation.md#branches-age-out)), never merged into `main`, never force-pushed. Created in milestone 1 if PR 183's first use has not already.

| Path                       | Holds                                     | Published |
| -------------------------- | ----------------------------------------- | --------- |
| `prd/`                     | The PRDs, moved from `knowledge/product/` | Yes       |
| `kb/`                      | KB articles, one topic per page           | Yes       |
| `kb/images/`               | Images doc pages use                      | Yes       |
| `screenshots/<pr-branch>/` | PR review images                          | No        |
| `_config.yml`, `index.md`  | The site's config and landing page        | Yes       |

### Agents still need the PRDs

Plans and `skill/prd` read and write PRDs. An agent checks out the branch beside the repo (`ai-git worktree add ../folio-docs docs`), and `paths.product` in `.aiconfig.json` points at `../folio-docs/prd`, so `aif config paths.product` keeps answering. The ai-foundation rules name `{paths.product}` as the home, so they stay correct. Folio's own text that names `knowledge/product/` changes: `project-standards.md`, README, PLANS.md, eight plans and `01_introduction_and_goals.md`. Whether `aif` accepts a path outside the repository is checked first in milestone 2.

KB articles are a new kind of document with no home in the document-types rule. They are product docs (what a feature does, for whom), so they live beside the PRDs under the same rule; `project-standards.md` says so in one line.

### The site

GitHub Pages serves the `docs` branch directly ("Deploy from a branch", root), built by Pages' own Jekyll with the Just the Docs theme. There is no workflow or build to maintain. The research brief (2026-12-18) found:

- `remote_theme: just-the-docs/just-the-docs@v0.12.0` (pinned) works on this build when `jekyll-remote-theme` is listed under `plugins:`. Pages runs Jekyll 3.10 in safe mode, so only allowlisted plugins work; the theme needs none extra. Sources: [Pages versions](https://pages.github.com/versions/), [jekyll-remote-theme](https://github.com/benbalter/jekyll-remote-theme), [releases](https://github.com/just-the-docs/just-the-docs/releases).
- Files with no front matter still render, and relative `.md` links and GFM tables work, through Pages' default plugins ([About Pages and Jekyll](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/about-github-pages-and-jekyll)). The sidebar lists only pages with a title, so `prd/index.md` and `kb/index.md` set `title` and `nav_order`, and each page sets `parent` ([navigation docs](https://github.com/just-the-docs/just-the-docs/blob/main/docs/navigation/main/index.md)).
- Search is built in, with no setup step ([search docs](https://github.com/just-the-docs/just-the-docs/blob/main/docs/search.md)).
- `screenshots/` is excluded with `exclude:`; `baseurl` is set explicitly to `/folio`.
- Limits: 10-minute deploy, soft limit of 10 builds an hour, 1 GB site ([limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)). Untested in a real build.

### Architecture docs

`02_02_repository_automation.md` gains a short section on the `docs` branch and the site; the site has no file on `main`, so it adds no `key_files`. `09_09_stack_testing_packaging.md` gains the screens command and its config as `key_files`.

## Milestones

### 1. Screenshots in PRs

- Does: checks where capture can run (packaged app under `xvfb`, else the mock-host renderer); `npm run screens` with scenes for every page in `PAGES` in light and dark; the commit-and-print script; creates `docs` if missing; updates PR 183's rule only to name the command.
- Acceptance criteria: in a cloud container, one command produces light and dark PNGs of every page from fixture data, and the script puts them on `docs` and prints Markdown that renders in a PR body; dark mode is confirmed.
- Verified by: running it in a fresh container and on a real PR; unit tests for the path and Markdown logic.

### 2. Move the PRDs to `docs`

- Does: adds `prd/` to `docs`, points `paths.product` at the worktree, removes `knowledge/product/` from `main`, rewrites every link, documents the worktree step.
- Acceptance criteria: `aif config paths.product --abs` resolves to the worktree's `prd/`; `grep -r knowledge/product` on `main` finds nothing; `aif index architecture --check` passes.
- Verified by: the commands above and a link check over the changed Markdown.

### 3. Site and KB scaffold

- Does: `_config.yml`, landing page, section index pages, `parent` front matter on each PRD, a KB page template and one example KB article. Jeremy turns on Pages from `docs`, root, in repository settings.
- Acceptance criteria: the site shows a sidebar with PRD and KB sections and working search; every PRD's internal links work; `screenshots/` is not served.
- Verified by: the deployed site and a link check.

## Requirements

- Security: the repository is public, so scenes load fixture data only and never a real `.folio` file, and captures show no real file path or user name. The capture script never pushes anywhere but `docs`. The site has no analytics or third-party scripts beyond the pinned theme. `main`'s required checks are unchanged.
- Logging: the capture command logs each scene and file written, and the script logs the commit it made; failures name the scene or path.

## Open questions

1. Does `aif config` accept a `paths.product` outside the repository? If not: an ai-foundation change, or a symlink. Checked in milestone 2; Jeremy decides if it fails.
