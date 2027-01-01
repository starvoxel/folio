---
section: '02.02'
title: 'Repository automation'
lifecycle: published
tags: [constraints, ci, dependencies]
key_files:
  - .npmrc
  - .github/workflows/ci.yml
  - .github/dependabot.yml
  - .github/workflows/dependabot-automerge.yml
  - .github/workflows/aif-cleanup.yml
  - .github/workflows/aif-open-pr.yml
  - .github/workflows/aif-merge.yml
  - .github/workflows/aif-update.yml
  - .github/workflows/codeql.yml
  - .githooks/commit-msg
  - scripts/session-start.sh
  - scripts/install-hooks.mjs
  - scripts/install-node.sh
  - scripts/check-install-policy.mjs
---

> How the repository keeps its install chain safe, its dependencies current and its branches tidy.

## Install hardening

| Guard                                                                                                                                                     | Where                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Dependency install scripts are blocked unless `allowScripts` lists them. `esbuild`'s is denied: it only speeds up its launcher, and `tsx` runs without it | `.npmrc`, with the list in the root `package.json` |
| Releases younger than seven days are refused (`min-release-age`), and so are unknown npm settings                                                         | `.npmrc`                                           |
| CI installs from the lockfile (`npm ci`) and verifies registry signatures                                                                                 | `ci.yml`                                           |
| CI fails unless npm refuses a probe dependency that has an install script                                                                                 | `scripts/check-install-policy.mjs`                 |

No stable Node bundles npm 12 yet, so CI and `scripts/install-node.sh`, which sets up cloud sessions, install it explicitly. That script verifies Node's checksum and takes the newest LTS release without the seven-day wait, because Node ships security fixes as point releases.

## Branches age out

Cloud sessions cannot delete remote branches, so [aif-cleanup.yml](../../.github/workflows/aif-cleanup.yml) sorts them on a schedule into Active, Stale and Archive. Its header and ai-foundation's `cleanup-branches` action own the rules. Folio changes two settings, in repository Actions variables:

| Variable                      | Folio value | Effect                                                                                              |
| ----------------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| `CLEANUP_KEEP_EMPTY_BRANCHES` | `false`     | An empty branch ages out whatever its name; the default keeps one unless it is an AI or test branch |
| `CLEANUP_PROTECTED_BRANCHES`  | `docs`      | Kept for ever, with the default branch                                                              |

## Pull requests opened by the bot

A pull request made from a cloud session belongs to the person who owns the session, who then cannot review it. [aif-open-pr.yml](../../.github/workflows/aif-open-pr.yml) opens it as the bot instead, when a commit message pushed to a `claude/**` or `ccr-**` branch carries a `PR-Title:` block. The workflow's header owns the format and the settings it needs; without them it does nothing and stays green.

## Merging

A person with write access comments `/merge`, and [aif-merge.yml](../../.github/workflows/aif-merge.yml) merges the pull request once every required check is green, first merging `main` into a branch that is behind. No agent posts that comment. Until the repository variable `MERGE_BOT_LIVE` is `true`, it only says what it would do. The workflow's header owns its settings.

## Code analysis

[codeql.yml](../../.github/workflows/codeql.yml) runs CodeQL on pull requests, pushes to `main` and weekly, in place of GitHub's default setup, which cannot exclude paths.

## Local set-up

[session-start.sh](../../scripts/session-start.sh) sets up a cloud session: Node, the git hooks in `.githooks/` and the arc42 index. `npm install` enables the hooks elsewhere. The `commit-msg` hook only warns when a commit changes a section's `key_files` without the section or a waiver.

## Dependency updates and security

[aif-update.yml](../../.github/workflows/aif-update.yml) separately refreshes the committed ai-foundation install daily and keeps one update pull request open.

```mermaid
flowchart TD
  release["New npm or action release"] --> age["Seven-day cooldown"]
  own["New ai-foundation release"] -->|"no cooldown"| pr
  advisory["Security advisory"] -->|"no cooldown,<br/>minimum patched version"| pr
  age --> pr["Dependabot pull request,<br/>coupled packages grouped"]
  pr --> checks["Required checks"]
  checks --> group{"In a patches<br/>group?"}
  group -->|"yes, merged<br/>automatically"| main["main"]
  group -->|no| person["Reviewed and<br/>merged by a person"] --> main
```

- _Schedule._ npm weekly, GitHub Actions daily.
- _Groups._ Packages that need each other's exact version ranges move in one pull request; an architecture test fails when two of them land in different groups. TypeScript and its linter are held back until the linter supports the next release.
- _Workspaces._ Only the root entry opens npm pull requests, because Dependabot does not see the root lockfile from a workspace folder ([dependabot-core#6346](https://github.com/dependabot/dependabot-core/issues/6346)). A second entry ignores everything in the workspace folders; an architecture test keeps its list complete. An alert raised only for a workspace's `package.json` therefore gets no pull request and must be fixed by hand.
- _Always a person._ `zod`, which validates untrusted input, is kept out of the `patches` group.
- _Electron and Chromium._ Electron security updates get their own pull request. Chromium point releases carry no advisory, so they arrive with the weekly Electron update. For an urgent fix, run `npm install --min-release-age=0 electron@<exact version>`, which leaves `.npmrc` untouched, and give the reason in the commit message.
- _Trap._ `npm ci` still installs a locked version younger than seven days; only a fresh resolve is refused.
