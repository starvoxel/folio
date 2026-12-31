# Plan: Complete the arc42 docs

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Approved           |
| Approved by | Jeremy, 2026-12-31 |
| Created     | 2026-12-31         |
| PR code     | P                  |

## Goal

Make `knowledge/architecture/` describe how the app works today, in the arc42 structure. Sections 5, 6, 7, 8, 10 and 12 are missing, and most of the description of the app sits under 9, architecture decisions.

## Scope

- In: the six missing sections; moving descriptive text out of 9 into them; tighter `key_files` (09.01 lists 46 files); the links that the moves affect; a rule in `project-standards.md` saying what goes in which section.
- Out: code changes; new decisions or quality targets; `knowledge/product/` and `knowledge/research/`.

## Approach

Move text and diagrams rather than rewrite them, so each claim has one home. Write new text only where nothing covers the subject, and check it against the code. Frontmatter and `key_files` follow ai-foundation's `architecture-docs` rules; section 5 files use arc42's white-box headings (overview diagram, motivation, contained building blocks, interfaces). Diagrams and wording follow "Architecture docs" in `project-standards.md`.

Section 9 keeps every decision: AD numbers, file names and `## AD-n` headings stay, so links to them hold. Each decision keeps its context, choice, reasons, consequences and rejected alternatives; how the thing works moves out. 09.03 and 09.04 hold no decision, so they are moved whole and deleted.

| Today                                     | Moves to            |
| ----------------------------------------- | ------------------- |
| 04 solution structure and package imports | 05 (04 links to it) |
| 09.01 import pipeline, rules, classifier  | 05.06, 05.07        |
| 09.01 money, dates, ids, lines            | 08.01               |
| 09.02 command path, change sets           | 05.01, 08.02        |
| 09.03 records and household               | 05.07, 08.01        |
| 09.04 modules                             | 05.02, 08.03        |
| 09.05 file contents and decoding          | 05.03               |
| 09.06 saving, locks, backups              | 05.04, 06.02, 07    |
| 09.07 host, file session, menus, drops    | 05.04, 05.05, 06.02 |
| 09.08 packages, layouts, UI rules         | 05, 05.05, 08.06    |
| 09.09 testing, packaging                  | 07, 08.07           |
| 09.10 hardening rules and capture         | 08.04               |
| 09.11 audit and diagnostic logging        | 08.02, 08.05        |

The `aif` staleness check and `npm run check` run on each milestone.

## Milestones

One pull request each, stacked in order, the first on the transfers plan close-out (#246). Every milestone meets these: the listed files exist; text that moved is gone from its old place; no link or anchor breaks; each removed claim is listed in the pull request with its reason. Verified by a link and anchor check across the repository, every Mermaid block rendered, `aif index architecture --check`, `npm run check`, and an independent review of old against new text and of new claims against the code.

### 1. Building blocks

- Does: 05 (the packages and apps), 05.01 core and commands, 05.02 module host and modules, 05.03 budget file, 05.04 host (main process and preload), 05.05 renderer, 05.06 statement import, 05.07 household records and rules; the `project-standards.md` rule.
- Acceptance criteria: every directory under `apps/`, `packages/*/src/`, `tools/` and `scripts/` belongs to a block that 05 or a 05.NN names.

### 2. Runtime and deployment

- Does: 06 index, 06.01 startup and module registration, 06.02 open, save and close, 06.03 import a statement and match transfers; 07 the packaged app, its files on a household's computer, and CI runners.
- Acceptance criteria: each 06 scenario is a diagram traceable to code; 07 names each file the app writes and where.

### 3. Crosscutting concepts

- Does: 08 index, 08.01 domain model, 08.02 commands, undo and audit, 08.03 module rules, 08.04 security and privacy, 08.05 errors and logging, 08.06 UI and layouts, 08.07 testing.
- Acceptance criteria: section 9 holds decisions only; every security rule in 09.10, the path grants in 09.06, the limits in 09.05 and the logging rules in 09.11 survive, checked one by one.

### 4. Quality, glossary and close

- Does: 10 quality scenarios built from the goals in 01 and the requirement ids they cite; 12 glossary of the domain and architecture terms; refresh 01, 03, 04, 09's index and 11; set `lifecycle` on every section.
- Acceptance criteria: all 12 arc42 sections exist; each quality goal in 01 has at least one scenario saying what is built and what is planned.

## Requirements

- Security: no rule is lost in a move (milestone 3).
- Logging: no runtime change; the logging rules survive.

## Decisions

- Milestones 2 to 4 use `claude/eager-goldberg-0e1pqh-m2` to `-m4` (Jeremy, 2026-12-31).
- The stack takes `main`, with #259's edits to 09.09 and 11, through a conflict fix already in progress (Jeremy, 2026-12-31). This branch takes it from the stack before milestone 2.
