# Plan: Product docs site

| Field       | Value                                                          |
| ----------- | -------------------------------------------------------------- |
| Status      | Approved                                                       |
| Approved by | Jeremy, 2026-12-18; PRD life (Decisions, 1) Jeremy, 2026-12-30 |
| Created     | 2026-12-18                                                     |

## Goal

Give Folio's developers (Jeremy and agents) two things, in this order (Jeremy, 2026-12-18):

1. Screenshots in pull requests: an easy, repeatable way for an agent to capture the UI states a PR touches from fixture data and show them directly in the PR body.
2. A place to read how the product works: a product page per area, and a knowledge base (KB: FAQs, how-tos, what a feature should look like), written from a usability standpoint, kept off `main` on the orphan `docs` branch, and published as a GitHub Pages site with a sidebar and search.

A PRD plans a new feature, and stays only until that feature is done. Product docs then replace it (Decisions, 1). Large new features, such as Investments or Retirement, start with a PRD again.

## Scope

- In: a capture command for PR screenshots; creating the `docs` branch; `product/` and `kb/` sections with page templates; the Pages site; replacing each area's PRD with product docs once the area ships.
- Out: automatic screenshot capture in CI (a follow-up once the [UI regression suite](regression-suite.md) has its screenshot comparison, which does the hard part); per-PR site previews (doc PRs are reviewed as rendered Markdown on GitHub, and UI review uses PR images); work tracking.

Decided with Jeremy, 2026-12-18: readers are the team, and the site being public with the repository is fine; PR images and doc images are kept separate; agents capture PR images by hand for now; doc PRs target `docs` and get his review like code; the site exists before the doc-writing branches start.

## Approach

### Screenshots in PRs

PR 183 sets the rule (`project-standards.md`, Workflow): which PRs need screenshots, which states, light and dark, fixture data only, and hosting at `screenshots/<pr-branch>/` on `docs`, embedded by raw URL. This plan makes the rule cheap to follow; it does not restate it.

- A capture command, `npm run screens`, with its own Playwright config (`playwright.screens.config.ts`) and scenes in `tests/screens/`. A scene opens a fixture, reaches one state, waits for `window.__folio.settled()`, and captures light and dark at one fixed size and scale 1 (the regression suite's settings). Agents add a scene for a state their PR touches; scenes stay as the catalog a later CI job reuses.
- Where it runs: agents work in Linux cloud containers. The first step of milestone 1 checks whether the packaged app runs there under `xvfb` (the privacy capture already does this in CI, `.github/workflows/privacy-capture.yml`). If not, scenes drive the renderer in a browser with the mock host, as `tests/integration/support/mock-app/` does; menus and native dialogs then can't be captured that way, which the rule's fallback (dragging images into the PR) covers.
- A small script commits the PNGs to `screenshots/<pr-branch>/` on `docs` with `ai-git` and pushes them straight to `docs`, with no pull request (Jeremy, 2026-12-18; product pages and KB articles go through PRs against `docs`), then prints the Markdown to paste into the PR's Screenshots section. Pure parts (paths, Markdown) stay apart from the git calls.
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

Every PRD, for v1 or a later feature, has the same life. It is written before the feature is planned, in `knowledge/product/` on `main`, where `paths.product` and `skill/prd` expect it. While the feature is being built it is the list of what is left, and once the feature is done it is replaced.

An area is a feature with its own PRD file, and has shipped when its plan is `Done`. Two pull requests then retire its PRD, in this order:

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

The shared `month-end-review.md` goes last, with the last v1 area. The design notes (`month-end-review-design.md`) and the prototype they describe (`design/Month-End_Financial_Review-v1.html`) are deleted with it, once the design standard (section O in [PLANS.md](../PLANS.md)) holds the rules worth keeping: colours, icons, type, spacing, messages and touch targets. Layout widths move to [09.08](../knowledge/architecture/09_08_ui_and_structure.md) where it lacks them. What each screen shows is on the product pages, written from the app.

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

### 3. Replace the v1 PRDs, area by area

- Does: for each v1 area, once its plan is `Done`, the two pull requests under "From PRD to product docs". This milestone is one pair per area, not one pull request. The areas do not wait for one another. PRDs for later features are replaced the same way, as the last step of their own plans.
- Acceptance criteria, per area: every requirement in the PRD is listed in the `main` pull request with where it went; the site has the area's product page and at least one how-to; the area's PRD file is gone, and no link to it or id of its requirements is left outside finished plans, `knowledge/research/`, `.claude/` and, until the last area, the shared files.
- Acceptance criteria, at the end: `knowledge/product/` holds no v1 PRD, the design notes and the prototype are gone, nothing outside finished plans and `knowledge/research/` cites one, by name or as "the PRD", and `aif index architecture --check` passes.
- Verified by: a search for the area's ids and file name, a link check, `npm run check` and the test suites, and a read of the new pages against the running app.

## Requirements

- Security: the repository is public, so scenes load fixture data only and never a real `.folio` file, and captures show no real file path or user name. The capture script never pushes anywhere but `docs`. The site has no analytics or third-party scripts beyond the pinned theme. `main`'s required checks are unchanged.
- Logging: the capture command logs each scene and file written, and the script logs the commit it made; failures name the scene or path.

## Decisions

1. New features are planned with a PRD, which a product page, KB articles and how-tos replace once the feature is done (Jeremy, 2026-12-30 and 2026-12-31). A PRD plans work and is not worth maintaining after it.
2. Finished plans and research keep the requirement ids they cite, as history (Jeremy, 2026-12-31).
3. The design notes and the prototype are planning material too, so they go with the last v1 area. A design standard replaces the rules in them (Jeremy, 2026-12-31).
