---
section: '02'
title: 'Architecture Constraints'
lifecycle: draft
tags: [constraints, stack, standards]
key_files:
  - .npmrc
  - tsconfig.base.json
  - eslint.config.js
  - licence-exceptions.json
---

> The fixed choices the architecture works within. The dependencies are in [02_01_stack.md](02_01_stack.md), the repository automation in [02_02_repository_automation.md](02_02_repository_automation.md).

## Technical constraints

| Constraint   | Detail                                                                                                                                                                          | Source                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Platform     | Desktop, on Windows and macOS. Not in v1: Linux, a read-only web version, a server-backed data store                                                                            | PRD constraints; decision 2026-11-12 |
| UI           | Electron, React, TypeScript and Fluent UI React v9 (AD-15, AD-17)                                                                                                               | Decision, 2026-11-12                 |
| Runtime      | The Chromium and Node inside Electron, pinned exactly. Electron ships a major roughly every two months, so updates are monthly work behind the regression suite (AD-18)         | Research, 2026-11-12                 |
| Storage      | One local budget file, opened like a document; it may sit in a shared or synced folder                                                                                          | PRD constraints                      |
| Data sources | CSV only; no bank connections                                                                                                                                                   | PRD constraints                      |
| Network      | None by default, and no listener. Online lookups are opt-in, and only with services that neither keep nor sell data                                                             | PRD H1.12                            |
| Currency     | One, the same for every account, in exact integer cents; no floating-point arithmetic on money                                                                                  | PRD assumption 2                     |
| Concurrency  | One editor at a time; two at once are not handled                                                                                                                               | PRD constraints                      |
| Licences     | MIT or equivalent (Apache-2.0, ISC, BSD, 0BSD); no paid components. The architecture tests check this; any other licence needs a decision recorded in `licence-exceptions.json` | Decision, 2026-11-05                 |
| Distribution | The household only in v1: unsigned installers, no auto-update (AD-20)                                                                                                           | Decision, 2026-11-12                 |
| Build tools  | npm 12 workspaces with a [hardened install](02_02_repository_automation.md#install-hardening), because the npm tree is large                                                    | Research, 2026-11-13                 |

## Organizational constraints: coding standards

Language and stack conventions come from the ai-foundation standards that `.aiconfig.json` selects, never from this repository. [project-standards.md](../../project-standards.md) holds only what is specific to Folio.

The build enforces what it can: strict compiler settings, lint with warnings as errors, a formatter check, and boundary rules between packages (AD-14).

## Product rules that act as constraints

- A locked month changes only through the guarded reopen (M1.7, M1.14, H1.8).
- Months close in order (M1.17).
- Closing and reopening a month save immediately (H1.6.2). Autosave and the save after an import keep a minimum gap between saves (H1.6.4). Saving never blocks the UI (H1.6.5).
