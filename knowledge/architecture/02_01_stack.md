---
section: '02.01'
title: 'Stack'
lifecycle: published
tags: [constraints, stack]
key_files:
  - .node-version
---

> What each direct dependency is for, and the stack choices not yet installed.

Exact versions live in the `package.json` files and the lockfile, and Dependabot moves them ([02.02 Repository automation](02_02_repository_automation.md)). Add a row when a package of a new kind arrives; a version bump needs no edit.

## Installed

| Package                                                                             | Used for                                                          |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Electron                                                                            | The desktop shell and its Chromium, pinned exactly                |
| TypeScript                                                                          | Strict, in every package                                          |
| Vite                                                                                | Building the renderer                                             |
| React                                                                               | The renderer                                                      |
| `@fluentui/react-components`, `@fluentui/react-icons`                               | The design system and icons (AD-15)                               |
| zod                                                                                 | Validating untrusted input at the boundaries                      |
| fflate                                                                              | Zip reading and writing for the budget file                       |
| re2js                                                                               | Running rule patterns in linear time (AD-9)                       |
| `@tanstack/react-virtual`                                                           | Drawing only the rows in view of a long table (AD-15)             |
| ws                                                                                  | Bridging the debugging pipe to Playwright                         |
| Vitest                                                                              | Unit, integration and architecture tests                          |
| Playwright                                                                          | End-to-end tests and the privacy capture                          |
| fast-check                                                                          | Property tests                                                    |
| tsx                                                                                 | Running TypeScript scripts (`npm run fixtures`)                   |
| dependency-cruiser                                                                  | The package boundary rules (AD-14)                                |
| `@electron/fuses`, `@electron/packager`                                             | Release-build fuses (AD-18) and packaging (AD-20)                 |
| `@electron/asar`                                                                    | Reading the packaged archive in the end-to-end tests              |
| ESLint, typescript-eslint, `eslint-plugin-jsdoc`, `eslint-config-prettier`, globals | Lint                                                              |
| Prettier                                                                            | Formatting                                                        |
| Testing Library, jsdom                                                              | Renderer component tests                                          |
| yaml, semver                                                                        | The architecture test that keeps dependency update groups coupled |

## Chosen, not installed

| Package | Choice                             |
| ------- | ---------------------------------- |
| ECharts | Charts behind chart models (AD-13) |

## Node and npm

Tooling runs on the newest release of Node 26 LTS (`.node-version`), because Node ships its security fixes as point releases. `engines` accepts Node 22.23.4 and later within npm 12's supported ranges.
