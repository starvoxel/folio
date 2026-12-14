---
section: '02.01'
title: 'Pinned stack'
lifecycle: draft
tags: [constraints, stack]
key_files:
  - package.json
  - .node-version
  - apps/desktop/package.json
  - packages/renderer/package.json
  - packages/core/package.json
---

> The exact versions the app and its tooling are pinned to, and the stack choices not yet installed.

Versions are exact and live in the `package.json` files and the lockfile ([app-scaffold.md](../../plans/app-scaffold.md)). Dependabot moves them ([02_02_repository_automation.md](02_02_repository_automation.md)).

## Installed

| Package                      | Version | Used for                                     |
| ---------------------------- | ------- | -------------------------------------------- |
| Electron                     | 45.6.1  | The desktop shell and its Chromium           |
| TypeScript                   | 6.0.3   | Strict, in every package                     |
| Vite                         | 8.4.1   | Building the renderer                        |
| React                        | 19.3.1  | The renderer                                 |
| `@fluentui/react-components` | 9.75.2  | The design system (AD-15)                    |
| `@fluentui/react-icons`      | 2.0.347 | Icons                                        |
| zod                          | 4.6.7   | Validating untrusted input at the boundaries |
| fflate                       | 0.8.3   | Zip reading and writing for the budget file  |
| ws                           | 8.23.0  | Bridging the debugging pipe to Playwright    |
| Vitest                       | 5.1.2   | Unit, integration and architecture tests     |
| Playwright                   | 1.65.1  | End-to-end tests and the privacy capture     |
| fast-check                   | 4.10.2  | Property tests                               |
| dependency-cruiser           | 18.8.0  | The package boundary rules (AD-14)           |
| `@electron/fuses`            | 2.1.3   | Release-build fuses (AD-18)                  |
| `@electron/packager`         | 20.3.0  | Packaging (AD-20)                            |

## Chosen, not installed

| Package                   | Choice                                        |
| ------------------------- | --------------------------------------------- |
| ECharts                   | Charts behind chart models (AD-13)            |
| `@tanstack/react-virtual` | Virtualized tables with Fluent markup (AD-15) |

## Node and npm

Tooling runs on Node 26 LTS (`.node-version`), always the newest release of that line because Node ships its security fixes as point releases. `engines` accepts Node 22.23.4 and later within npm 12's supported ranges.
