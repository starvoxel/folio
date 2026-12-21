---
section: '02.02'
title: 'Repository automation'
lifecycle: draft
tags: [constraints, ci, dependencies]
key_files:
  - .npmrc
  - .github/workflows/ci.yml
  - .github/dependabot.yml
  - .github/workflows/dependabot-automerge.yml
  - .github/workflows/aif-cleanup.yml
  - .github/workflows/aif-open-pr.yml
  - scripts/install-node.sh
  - scripts/check-install-policy.mjs
  - scripts/session-start.sh
  - .claude/settings.json
  - .githooks/pre-commit
  - .githooks/pre-push
---

> How the repository keeps its install chain safe, its dependencies current and its branches tidy.

## Install hardening

`.npmrc` blocks dependency install scripts unless `allowScripts` in the root `package.json` lists them (`esbuild`'s install script, which only speeds up its launcher, is denied: `tsx` runs without it), refuses releases younger than seven days (`min-release-age`) and rejects unknown keys. CI installs from the lockfile with `npm ci`, verifies registry signatures with `npm audit signatures`, and runs `npm run check:install-policy` (`scripts/check-install-policy.mjs`), which fails unless npm refuses a probe dependency that has an install script. No stable Node bundles npm 12 yet, so CI and `scripts/install-node.sh` install it explicitly.

`scripts/install-node.sh` installs the pinned Node release for cloud sessions and verifies its checksum. It takes the newest release of the LTS line without the seven-day wait, because Node ships security fixes as point releases.

## Branches age out

Cloud sessions cannot delete remote branches, so [aif-cleanup.yml](../../.github/workflows/aif-cleanup.yml) sorts them on a schedule into Active, Stale and Archive. Its header comment and ai-foundation's `cleanup-branches` action own the rules, schedule and manual-dispatch options. Folio tunes it with repository Actions variables, which need no code change:

| Variable                        | Folio value | Effect                                                                                              |
| ------------------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| `CLEANUP_KEEP_EMPTY_BRANCHES`   | `false`     | An empty branch ages out whatever its name; the default keeps one unless it is an AI or test branch |
| `CLEANUP_PROTECTED_BRANCHES`    | `docs`      | Kept for ever, with the default branch                                                              |
| every other `CLEANUP_*` setting | unset       | The ai-foundation default                                                                           |

## Pull requests opened by the bot

A pull request created from a cloud session is authored by the person who owns the session, who then cannot review it. [aif-open-pr.yml](../../.github/workflows/aif-open-pr.yml) opens it as the bot instead: on a push to a `claude/**` or `ccr-**` branch whose commit message carries a `PR-Title:` block, ai-foundation's `open-pr` action opens the pull request with the bot's token from Bitwarden and sets its labels, assignee and reviewers. The workflow's header owns the message format and the Actions settings it needs; without them it does nothing and stays green.

## Session and git hooks

[.claude/settings.json](../../.claude/settings.json) applies to every Claude Code session, including project threads and their subagents. Its session-start hook ([scripts/session-start.sh](../../scripts/session-start.sh)) installs the pinned Node in cloud sessions and links `node`, `npm` and `npx` into `~/.local/bin`, because project threads leave `CLAUDE_ENV_FILE` unset. It also points git at `.githooks` and builds the architecture index. A `PreToolUse` hook refuses raw `git` and `gh` in Bash, so commits and GitHub calls go through `ai-git`; it checks command text only, so it enforces workflow, not security.

The git hooks run for people and agents alike. `pre-commit` refuses a CSV outside `tests/fixtures/csv`, so a real bank export is not committed by accident. `pre-push` refuses a push while `aif index architecture --check` fails. `commit-msg` warns about a missing `Arch-Unaffected:` waiver. The hooks that need `aif` skip their check when it is missing.

## Dependency updates and security

Dependabot version updates run weekly for npm and daily for GitHub Actions, with a seven-day cooldown that matches `min-release-age`; ai-foundation's own action skips the cooldown, and the daily scan means its releases are proposed within a day. Packages that depend on each other's exact version ranges are grouped so they move in one pull request. An architecture test (`tests/architecture/dependabot-groups.test.ts`) fails when two such packages land in different groups. TypeScript is held back, together with its linter, until the linter supports the next release. Only the `patches` groups are auto-merged, after the required checks pass; `zod`, which validates untrusted input, and every other group are reviewed by a person.

Dependabot security updates are on. They bump to the minimum patched version and ignore the cooldown, so a fix is not held back a week. Electron security updates arrive in their own pull request. Advisories exist only for Electron's own issues: Chromium point releases carry no advisory, so they reach the project through the normal weekly Electron update. An urgent Electron or Chromium fix that cannot wait for the cooldown is installed by hand with `npm install --min-release-age=0 electron@<exact version>`, which leaves `.npmrc` untouched, and the reason goes in the commit message. A locked version younger than seven days still installs with `npm ci`; only a fresh resolve is refused.
