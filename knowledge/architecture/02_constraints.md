---
section: '02'
title: 'Architecture Constraints'
lifecycle: draft
tags: [constraints, stack, standards]
key_files:
  - package.json
  - .npmrc
  - tsconfig.base.json
  - eslint.config.js
  - licence-exceptions.json
---

> The fixed choices the architecture works within: platform and technical constraints, coding standards and product rules. The pinned stack is in [02_01_stack.md](02_01_stack.md), the repository automation in [02_02_repository_automation.md](02_02_repository_automation.md).

## Technical constraints

| Constraint   | Detail                                                                                                                                                                                                                                                                                                           | Source                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Platform     | Desktop app on Windows and macOS. Linux is not a v1 target. A read-only web version and a server-backed data store are wanted later; neither is built in v1                                                                                                                                                      | PRD constraints; decision 2026-11-12 |
| UI           | Electron, with React and TypeScript, and Fluent UI React v9 for components (AD-17, AD-15)                                                                                                                                                                                                                        | Decision, 2026-11-12                 |
| Runtime      | The Chromium and Node that ship inside Electron, pinned exactly. Electron releases a major roughly every two months, so updates are monthly work behind the regression suite (AD-18)                                                                                                                             | Research, 2026-11-12                 |
| Storage      | One local budget file opened like a document; may sit in a shared or synced folder                                                                                                                                                                                                                               | PRD constraints                      |
| Data sources | CSV only; no bank connections                                                                                                                                                                                                                                                                                    | PRD constraints                      |
| Network      | None by default; online lookups are opt-in and limited to services that neither keep nor sell data. The app opens no listener                                                                                                                                                                                    | PRD H1.12                            |
| Currency     | One currency, in dollars and cents; all accounts are assumed to use the same currency. Exact integer cents, no floating-point arithmetic on money                                                                                                                                                                | PRD assumption 2                     |
| Concurrency  | One editor at a time; two simultaneous editors are not handled                                                                                                                                                                                                                                                   | PRD constraints                      |
| Licences     | All dependencies MIT or equivalent (Apache-2.0, ISC, BSD, 0BSD); no paid components. The architecture tests check this in CI. Any other licence needs a recorded decision, kept in `licence-exceptions.json`                                                                                                     | Decision, 2026-11-05                 |
| Distribution | Household only for v1: unsigned installers are acceptable (Windows SmartScreen and macOS Gatekeeper will warn), and there is no auto-update (AD-20)                                                                                                                                                              | Decision, 2026-11-12                 |
| Build tools  | npm 12 workspaces, hardened: dependency install scripts blocked unless listed in `allowScripts`, new releases wait seven days (`min-release-age`), CI installs from the lockfile. These matter because the npm tree is large. The checks are in [02_02_repository_automation.md](02_02_repository_automation.md) | Research, 2026-11-13                 |

## Organizational constraints: coding standards

The project follows the ai-foundation standards for its stack, configured in `.aiconfig.json`: javascript, node, typescript, react, fluentui, electron and testing. Language and stack conventions live only in ai-foundation, never in this repository. [project-standards.md](../../project-standards.md) holds only Folio-specific conventions: the kinds of test and their layout and naming.

The build enforces what it can: strict compiler settings, lint with warnings as errors, a formatter check, and boundary rules between packages (AD-14).

## Product rules that act as constraints

- A locked month changes only through the guarded reopen (M1.7, M1.14, H1.8).
- Months close in order (M1.17).
- Closing and reopening a month save immediately (H1.6.2); autosave and the save after an import honour a minimum gap between saves (H1.6.4); saving never blocks the UI (H1.6.5).
