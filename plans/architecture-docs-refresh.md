# Plan: Architecture docs refresh

| Field       | Value              |
| ----------- | ------------------ |
| Status      | Done               |
| Approved by | Jeremy, 2026-12-24 |
| Created     | 2026-12-24         |
| PR code     | G                  |

## Goal

The 19 arc42 docs in `knowledge/architecture/` hold about 21,000 words and one diagram, an ASCII one. Explain structure and flow with diagrams, and cut the text to what a reader cannot get from the diagram or the code.

## Scope

- In: all 19 docs, as they stand on top of #219; a rule in `project-standards.md` that keeps new text this way (diagram first, and the keep and cut table below); the code letter G in `PLANS.md` and `project-standards.md`.
- Out: code changes; new decisions; splitting, renaming or renumbering docs; `knowledge/product/`, `knowledge/research/` and other plans.

## Approach

**Diagrams** are Mermaid blocks, which GitHub renders, so they are reviewed and diffed as text and add no dependency. Each answers one question, has at most about 12 nodes, and replaces the text it covers. The kind is the UML diagram that fits, where Mermaid supports it: sequence, state or class; an entity-relationship diagram for stored records; a flowchart for decisions, pipelines and dependencies. What is planned is dashed in a flowchart and said in words in the other kinds. A doc that is already a lookup table gets none.

| Text                                                                             | What happens                   |
| -------------------------------------------------------------------------------- | ------------------------------ |
| Decision, its reason, consequences, rejected alternatives, revisit triggers      | Keep, shorter                  |
| Traps and limits the code does not make obvious; security and privacy rules      | Keep                           |
| Requirement ids (such as H1.8), what is built and what is planned                | Keep                           |
| Steps, branches and relationships                                                | Move into a diagram            |
| Walk-throughs of functions, fields and constants                                 | Cut; `key_files` leads to them |
| Text repeated from another doc, such as the test kinds in `project-standards.md` | Cut; link to the owner         |
| Dated history of how something was tried                                         | Cut; it stays in git history   |

AD numbers, file names and every heading that something links to stay as they are. Every claim kept or drawn is checked against the code. One that the code does not support is raised, not silently rewritten.

### Sample: AD-4, from 09.02

This replaces the whole AD-4 section, about 560 words, with about 170 words and a diagram.

> _Decision._ Every change to the model is a command. Its planner turns it into a change set, and one lock guard refuses a change set that touches a locked month. C1.12, H1.8, I1.11 and T1.11 are therefore one check, not many. A second check inside the domain types is planned ([month-end plan](month-end-review-and-locking.md), milestone 1).
>
> _(diagram below)_
>
> _Change sets._ Each part holds one record's value and list position before and after, so inverting a change set restores the model exactly. Commands carry their own ids and dates, so the same command always gives the same result.
>
> _Modules._ A module registers its own commands, planners and part handlers ([09_04_modules.md](../knowledge/architecture/09_04_modules.md)). Adding, editing or deleting a shared account also asks every module for its part, and any module can refuse. The month calendar is shared: closing covers every enabled module, and a closed month is locked for all of them. Enabling a module later adds checklist items to open months only.
>
> _Consequences._ Nothing else may change the model. The undo history and closing are not built yet.

```mermaid
flowchart TD
  caller["Screen or importer"] -->|command| planner["Planner for that command<br/>(core or module)"]
  planner -->|change set| guard{"Touches a<br/>locked month?"}
  planner -->|refused| failure["Typed failure,<br/>model unchanged"]
  guard -->|yes| failure
  guard -->|no| apply["Handler for each part<br/>(core or module)"]
  apply --> outcome["New model<br/>and its change set"]
  outcome -.-> undo["Undo history"]
  outcome -.-> audit["Audit log"]
```

## Milestones

One pull request each, stacked in order, the first on #219. For every milestone:

- Acceptance criteria: the planned diagrams are there; everything in a "Keep" row above survives or is listed in the pull request with the reason it went; no link into the docs breaks. The word targets are guides, not gates.
- Verified by: every Mermaid block renders, viewed as an image in light and dark; a script checks links and anchors across the repository; `aif index architecture --check` and `npm run check`; the independent reviewer compares old and new text for lost decisions and checks claims against the code.

### 1. Overview (01, 02, 02.01, 02.02, 03, 04, 11)

4,600 words to about 2,700. Also adds the `project-standards.md` rule. The risk register, the constraints and the stack stay tables.

| Doc   | Diagram                                                                      |
| ----- | ---------------------------------------------------------------------------- |
| 01    | The monthly flow, import to close, with the guarded reopen                   |
| 02.02 | How a dependency update reaches `main`: cooldown, groups, checks, who merges |
| 03    | System context, replacing the ASCII diagram                                  |
| 04    | None: a folder tree, which read more easily than a dependency diagram        |

### 2. Domain (09, 09.01, 09.02, 09.03)

5,800 words to about 3,000.

| Doc   | Diagram                                                                                                                     |
| ----- | --------------------------------------------------------------------------------------------------------------------------- |
| 09.01 | The import pipeline, with where a file is refused; the classifier as a decision tree                                        |
| 09.02 | The command path (above); what undo keeps and drops after a month closes, using the January to March example                |
| 09.03 | The records and how they refer to each other; how the current balance is worked out; a transfer from suggestion to decision |

### 3. File, modules and host (09.04 to 09.07)

5,300 words to about 2,800.

| Doc   | Diagram                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------- |
| 09.04 | How a module registers itself at startup, in the core and the renderer; read, carry or refuse a module when opening |
| 09.05 | What is inside a `.folio` file; decoding, with the failure each step can give                                       |
| 09.06 | An atomic save, including changed on disk; taking a lock, including a stale one                                     |
| 09.07 | Renderer, `HostApi` and its hosts; opening a file, including the damaged-file offer; closing with unsaved work      |

### 4. UI, testing, privacy and logging (09.08 to 09.11)

5,600 words to about 3,200.

| Doc   | Diagram                                                                                                                                |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 09.08 | How a layout is chosen from profile and width class, with the fallbacks; how one chart model feeds the chart, table and legend         |
| 09.09 | How Playwright drives the release binary through the debugging pipe, and where the guard refuses; what is packaged from one app folder |
| 09.10 | The layers a request meets before it could leave the computer; the capture job                                                         |
| 09.11 | What is written to the log for each kind of error; how a change becomes an audit entry                                                 |

## Requirements

- Security: every rule in 09.10, the path grants in 09.06 and the limits in 09.05 survive, checked one by one in review.
- Logging: none; no runtime change. The rules in 09.11 survive.

## Decisions

- Based on #219, the tip of the stack, not #220: the pull requests between them edit the same docs, and each would have had conflicts to resolve (Jeremy, 2026-12-24). If the stack grows before milestone 1 starts, ask again.
- The rule in `project-standards.md` is in scope (Jeremy, 2026-12-24).
- Use any UML diagram Mermaid supports where it fits, such as sequence diagrams (Jeremy, 2026-12-24). The milestone tables name the subject; the kind follows this rule.
- AD-4's second check stays planned; it is described in the [month-end plan](month-end-review-and-locking.md), milestone 1 (Jeremy, 2026-12-24).
- Docs describe as planned only what a milestone in a `plans/` file covers. Ideas under "Later" in `PLANS.md` come out, unless they are a reason for a decision already made. This holds for every milestone here (Jeremy, 2026-12-29).

## Outcome

All four milestones merged (#222, #223, #232, #240). The 19 docs went from no Mermaid diagrams to 35, and from about 21,400 words to 17,900, of which 2,600 are inside diagrams. That is well above the guides, which add up to about 11,700, because decisions, limits and security rules stayed.

- Text in the sequence diagrams is moved beside the lines it would cross by a style line at the top of each that needs one, with fixed offsets worked out for Mermaid 12.4.1, the version GitHub used. Changing such a diagram's text or parts means working them out again.
- The review of milestone 3 found that saving dropped a budget file's permissions, a code change and so outside this plan: #250.
