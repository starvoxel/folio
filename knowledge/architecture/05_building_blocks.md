---
section: '05'
title: 'Building Block View'
lifecycle: published
tags: [structure, packages]
key_files:
  - .dependency-cruiser.cjs
---

> The packages and apps Folio is built from, and which may use which.

## Overview Diagram

An arrow means "imports".

```mermaid
flowchart TD
  desktop["apps/desktop<br/>Electron main and preload"] --> api["packages/host-api<br/>HostApi, FileStore, mock"]
  desktop --> core["packages/core<br/>domain, commands, file format"]
  renderer["packages/renderer<br/>React app"] --> api
  renderer --> core
  desktop -.->|"ships the built files,<br/>imports nothing"| renderer
```

## Motivation

The domain must run without a UI or a host, and the host and design system must be replaceable (AD-14, AD-19). `core` and `host-api` import no other workspace package today; `host-api` may import `core`. The [dependency rules](../../.dependency-cruiser.cjs) fail an import the other way.

## Contained Building Blocks

| Block                   | Responsibility                                                                                                                     | Detail                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core                    | Money, dates, the model, commands and the lock guard                                                                               | [05.01 Core](05_01_core.md)                                                                                                                                    |
| Module host and modules | What each module adds, and how it joins the core and the screens                                                                   | [05.02 Module host and modules](05_02_modules.md)                                                                                                              |
| Budget file             | Encoding and decoding `.folio` files                                                                                               | [05.03 Budget file codec](05_03_budget_file.md)                                                                                                                |
| Desktop host            | The Electron main process and preload behind `HostApi`                                                                             | [05.04 Desktop host](05_04_desktop_host.md)                                                                                                                    |
| Renderer                | Screens, layout, design system and the file session                                                                                | [05.05 Renderer](05_05_renderer.md)                                                                                                                            |
| Statement import        | From CSV bytes to one command                                                                                                      | [05.06 Statement import](05_06_import.md)                                                                                                                      |
| Household records       | Transactions, transfers, categories, rules and the classifier                                                                      | [05.07 Household records and rules](05_07_household_records.md)                                                                                                |
| Tooling                 | Lint rules (`tools/eslint`), capture analyzers (`tools/privacy-capture`), set-up scripts (`scripts/`) and git hooks (`.githooks/`) | [08.07 Lint](08_07_testing.md#lint), [02.02 Repository automation](02_02_repository_automation.md), [08.04 The capture](08_04_security_privacy.md#the-capture) |

## Solution structure

```
folio/
├── packages/
│   ├── core                   domain, commands, file format
│   ├── host-api               the HostApi and FileStore interfaces, and a mock
│   └── renderer               React app: screens, layout, file session
│       └── src/ui/fluent/     the only place that imports Fluent UI (AD-15)
├── apps/
│   ├── desktop                Electron main process, preload bridge, packaging
│   └── web                    (planned) read-only browser check of the renderer
├── tools/
│   ├── eslint                 the project's own lint rules
│   └── privacy-capture        analyzers for the network capture (AD-18)
├── scripts/                   Node install, git hooks, install-policy check
└── tests/
    ├── integration/           real disk, a real browser engine
    ├── architecture/          structural rules of the codebase
    └── e2e/                   Playwright against the packaged app
```
