# Plan: File purpose comments

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Done               |
| Approved by | Jeremy, 2026-12-13 |
| Created     | 2026-12-13         |
| PR code     | B                  |

## Goal

Every non-test source file says what it is for, right under the file header block. Today the header holds only name, author, date and copyright, and 151 of 158 non-test source files have no purpose comment. A purpose comment is a `/** */` block directly under the header and followed by a blank line; a block attached to the first declaration documents that declaration and does not count. A lint rule keeps it that way.

## Scope

- In: a `/** ... */` purpose comment after the header in each non-test `.ts`, `.tsx`, `.js`, `.mjs` and `.cjs` file under `apps/`, `packages/`, `tools/` and the root configs; a `folio/file-purpose` ESLint rule; the requirement in `project-standards.md` "Comments".
- Out: test files (their `describe` names already state the subject), `.d.ts` and generated files, `.claude/` (ai-foundation owns it and ESLint ignores it), `design/`, and changing the ai-foundation standards, which stay "encouraged".

## Approach

- `project-standards.md` wins over the general standards, so the requirement goes in its "Comments" section as Folio's approved deviation from `javascript_base`.
- The comment says what the file holds and, where not obvious, why it is separate. It follows `concise-comments` and `unslop` and is 1 to 3 lines, tighter than the general 4-line JSDoc limit. Files that already have a leading `/** */` block of that length are left alone; longer ones are shortened.
- The rule lives in `tools/eslint/folio-plugin.js` beside `file-header` and is enabled for non-test source files only. It reports a file with no detached `/** */` block directly under the header, and one whose block runs past 3 description lines. It has no autofix, since the text needs judgement.
- Architecture: the plugin is described in [02_constraints.md](../knowledge/architecture/02_constraints.md); update it if it names the rules.

## Milestones

One pull request each, stacked in order, per the working agreement in `project-standards.md`.

### 1. Core and host API

- Does: purpose comments for the files missing one in `packages/core` (48) and `packages/host-api` (4).
- Acceptance criteria: each file opens with an accurate purpose of 1 to 3 lines; no code changes.
- Verified by: `npm run check`; diff shows only comment additions; reviewer reads each comment against its file.

### 2. Renderer

- Does: the same for `packages/renderer` (44 files).
- Acceptance criteria: as milestone 1.
- Verified by: as milestone 1.

### 3. Desktop app, tools and root configs

- Does: the same for `apps/desktop` (45), `tools/privacy-capture` (6) and the root configs `eslint.config.js`, `vitest.config.ts` and the two `playwright` configs (4).
- Acceptance criteria: as milestone 1. Together with 1 and 2, no non-test source file lacks a purpose comment.
- Verified by: as milestone 1.

### 4. Lint rule and standard

- Does: add `folio/file-purpose` with unit tests, enable it as an error, and add the requirement to `project-standards.md` "Comments".
- Acceptance criteria: `npm run check` passes on the whole repo; the rule flags a file with a header but no purpose comment, accepts one of 1 to 3 lines, flags one of 4 or more, and ignores test and `.d.ts` files; the standard names the rule.
- Verified by: unit tests for the rule beside the existing `folio-plugin` tests; `npm run check`; `aif validate` not needed (no AI components change).

## Requirements

- Security: none; comments only. No comment may include secrets, paths to personal data or financial examples.
- Logging: none; no runtime change.

## Open questions

- Should test files be exempt? The plan assumes yes. Tell me if you want them covered, which would add about 95 files.

## Outcome

All four milestones merged (#147, #149, #151, #154). All 158 non-test source files now open with a 1 to 3 line purpose comment (151 gained one), and `folio/file-purpose` fails the build when one is missing or too long. Reviews returned milestones 1 to 3 once each for comments that were false or repeated their JSDoc, which is why the standard says the comment never repeats the main export's JSDoc. One open finding remains: #153, rare edge cases the rule does not catch.
