# Plan: Product docs site

| Field       | Value                                                            |
| ----------- | ---------------------------------------------------------------- |
| Status      | Approved                                                         |
| Approved by | Jeremy, 2026-12-18; PRD change (Decisions, 1) Jeremy, 2026-12-30 |
| Created     | 2026-12-18                                                       |

## Goal

Give Folio's developers (Jeremy and agents) two things, in this order (Jeremy, 2026-12-18):

1. Screenshots in pull requests: an easy, repeatable way for an agent to capture the UI states a PR touches from fixture data and show them directly in the PR body.
2. A place to read how the product works: a product page per area, and a knowledge base (KB: FAQs, how-tos, what a feature should look like), written from a usability standpoint, kept off `main` on the orphan `docs` branch, and published as a GitHub Pages site with a sidebar and search.

The PRDs planned the first version and are not kept long term. As each area ships, its product docs replace its PRD (Decisions, 1).

## Scope

- In: a capture command for PR screenshots; creating the `docs` branch; `product/` and `kb/` sections with page templates; the Pages site; replacing each area's PRD with product docs once the area ships.
- Out: automatic screenshot capture in CI (a follow-up once the [UI regression suite](regression-suite.md) has its screenshot comparison, which does the hard part); per-PR site previews (doc PRs are reviewed as rendered Markdown on GitHub, and UI review uses PR images); work tracking.

Decided with Jeremy, 2026-12-18: readers are the team, and the site being public with the repository is fine; PR images and doc images are kept separate; agents capture PR images by hand for now; doc PRs target `docs` and get his review like code; the site exists before the doc-writing branches start.

## Approach

### Screenshots in PRs

PR 183 sets the rule (`project-standards.md`, Workflow): which PRs need screenshots, which states, light and dark, fixture data only, and hosting at `screenshots/<pr-branch>/` on `docs`, embedded by raw URL. This plan makes the rule cheap to follow; it does not restate it.

- A capture command, `npm run screens`, with its own Playwright config (`playwright.screens.config.ts`) and scenes in `tests/screens/`. A scene opens a fixture, reaches one state, waits for `window.__folio.settled()`, and captures light and dark at one fixed size and scale 1 (the regression suite's settings). Agents add a scene for a state their PR touches; scenes stay as the catalog a later CI job reuses.
- Where it runs: agents work in Linux cloud containers. The first step of milestone 1 checks whether the packaged app runs there under `xvfb` (the privacy capture already does this in CI, `.github/workflows/privacy-capture.yml`). If not, scenes drive the renderer in a browser with the mock host, as `tests/integration/support/mock-app/` does; menus and native dialogs then can't be captured that way, which the rule's fallback (dragging images into the PR) covers.
- A small script commits the PNGs to `screenshots/<pr-branch>/` on `docs` with `ai-git` and pushes them straight to `docs`, with no pull request (Jeremy, 2026-12-18; only PRD and KB changes go through PRs against `docs`; since 2026-12-30, product pages and KB articles), then prints the Markdown to paste into the PR's Screenshots section. Pure parts (paths, Markdown) stay apart from the git calls.
- Dark mode over the harness connection is unconfirmed (PR 183); milestone 1 confirms `data-theme` reads `dark`.

### The `docs` branch

Orphan, kept for ever by branch cleanup (`CLEANUP_PROTECTED_BRANCHES`, [02_02](../knowledge/architecture/02_02_repository_automation.md#branches-age-out)), never merged into `main`, never force-pushed. Created in milestone 1 if PR 183's first use has not already.

| Path                       | Holds                                        | Published |
| -------------------------- | -------------------------------------------- | --------- |
| `product/`                 | One page per area: what it does and for whom | Yes       |
| `kb/`                      | KB articles, one topic per page              | Yes       |
| `kb/images/`               | Images doc pages use                         | Yes       |
| `screenshots/<pr-branch>/` | PR review images                             | No        |
| `_config.yml`, `index.md`  | The site's config and landing page           | Yes       |

### From PRD to product docs

PRDs stay in `knowledge/product/` on `main`, where `paths.product` and `skill/prd` expect them, as the list of what is left to build. Nothing moves to `docs`. A PRD written for later work has the same life.

An area has shipped when its plan is `Done`. Two pull requests then retire its PRD, in this order:

1. _Against `docs`:_ the area's product page, its KB articles and its how-tos, checked against the app rather than copied from the PRD.
2. _Against `main`:_ delete the area's PRD file and everything that points to it.

What each part of the PRD becomes:

| In the PRD                                                       | Afterwards                                                                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| What a feature does, for whom                                    | The product page                                                                                                       |
| How to do something, common questions                            | A KB article or how-to                                                                                                 |
| A rule the code must keep                                        | The code and its tests; the architecture docs where a decision depends on it                                           |
| A requirement that was not built                                 | The PRD of the work that will build it, or "Later" in `PLANS.md`                                                       |
| An id (H1.11) in code, tests, architecture docs or an open plan  | Replaced by the rule in a few words, or removed where the text already says it. In another area's PRD, the same        |
| Shared context: constraints, success measures, product structure | The architecture docs for constraints, the site's landing page for the rest; later modules go to "Later" in `PLANS.md` |
| An id or link in a finished plan                                 | The id stays as history; the link becomes plain text                                                                   |

The shared `month-end-review.md` goes last, with the last v1 area. The design notes (`month-end-review-design.md`) are not a PRD and stay until Jeremy decides (Open questions).

Product pages and KB articles live on `docs`, not in `{paths.product}`, the home the document-types rule gives product docs; `project-standards.md` says so in one line.

### The site

GitHub Pages serves the `docs` branch directly ("Deploy from a branch", root), built by Pages' own Jekyll with the Just the Docs theme. There is no workflow or build to maintain. The research brief (2026-12-18) found:

- `remote_theme: just-the-docs/just-the-docs@v0.12.0` (pinned) works on this build when `jekyll-remote-theme` is listed under `plugins:`. Pages runs Jekyll 3.10 in safe mode, so only allowlisted plugins work; the theme needs none extra. Sources: [Pages versions](https://pages.github.com/versions/), [jekyll-remote-theme](https://github.com/benbalter/jekyll-remote-theme), [releases](https://github.com/just-the-docs/just-the-docs/releases).
- Files with no front matter still render, and relative `.md` links and GFM tables work, through Pages' default plugins ([About Pages and Jekyll](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/about-github-pages-and-jekyll)). The sidebar lists only pages with a title, so `product/index.md` and `kb/index.md` set `title` and `nav_order`, and each page sets `parent` ([navigation docs](https://github.com/just-the-docs/just-the-docs/blob/main/docs/navigation/main/index.md)).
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

### 2. Site and KB scaffold

- Does: `_config.yml`, landing page, section index pages, a template for a product page and for a KB article, one example KB article, and in `project-standards.md` the line on where product docs live, and "requirement ids" under "Architecture docs" changed to "requirement ids while their PRD exists". Jeremy turns on Pages from `docs`, root, in repository settings.
- Acceptance criteria: the site shows a sidebar with Product and KB sections and working search; internal links work; `screenshots/` is not served.
- Verified by: the deployed site and a link check.

### 3. Replace the PRDs, area by area

- Does: for each v1 area, once its plan is `Done`, the two pull requests under "From PRD to product docs". This milestone is one pair per area, not one pull request. The areas do not wait for one another.
- Acceptance criteria, per area: every requirement in the PRD is listed in the `main` pull request with where it went; the site has the area's product page and at least one how-to; the area's PRD file is gone, and no link to it or id of its requirements is left outside finished plans, `knowledge/research/`, `.claude/` and, until the last area, the shared files.
- Acceptance criteria, at the end: `knowledge/product/` holds no v1 PRD, nothing outside finished plans and `knowledge/research/` cites one, by name or as "the PRD", and `aif index architecture --check` passes.
- Verified by: a search for the area's ids and file name, a link check, `npm run check` and the test suites, and a read of the new pages against the running app.

## Requirements

- Security: the repository is public, so scenes load fixture data only and never a real `.folio` file, and captures show no real file path or user name. The capture script never pushes anywhere but `docs`. The site has no analytics or third-party scripts beyond the pinned theme. `main`'s required checks are unchanged.
- Logging: the capture command logs each scene and file written, and the script logs the commit it made; failures name the scene or path.

## Decisions

1. The PRDs are not kept long term. They stay until v1 ships as the list of what is left to build, and each area's PRD is replaced by a product page, KB articles and how-tos when the area ships (Jeremy, 2026-12-30). This replaces moving them to the `docs` branch, and with it the question of whether `paths.product` may point outside the repository.

Details proposed with the change, for Jeremy to confirm in review: an area has shipped when its plan is `Done`; PRDs for later work are retired the same way; finished plans and research keep their ids.

## Open questions

1. What happens to the design notes at the end: keep them in the repository, move them to the site, or delete them? [Jeremy, before the last v1 area]
