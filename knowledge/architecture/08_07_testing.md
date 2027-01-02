---
section: '08.07'
title: 'Testing'
lifecycle: published
tags: [crosscutting, testing]
key_files:
  - tests/architecture/support/test-kinds.ts
  - .dependency-cruiser.cjs
  - tools/eslint/folio-plugin.js
  - eslint.config.js
  - packages/renderer/src/app/automation.ts
  - apps/desktop/src/main/debug-guard.ts
---

> What is tested where, and how a test drives the app. Why: [AD-14: Package layout, UI state and testing](09_08_ui_and_structure.md#ad-14-package-layout-ui-state-and-testing) and [AD-16: Testing and drivability without a network port](09_09_stack_testing_packaging.md#ad-16-testing-and-drivability-without-a-network-port).

## Kinds of test and enforced rules

_Tests_ come in four kinds, defined in [project-standards.md](../../project-standards.md#kinds). What a test touches decides its kind, not its folder or how much it covers.

- _A unit test is any test file outside the other kinds' folders_, so a new folder of helpers needs no rule change. `tests/architecture/support/test-kinds.ts` holds the definition; Vitest and the placement check read it, and a test keeps the dependency-cruiser copy in step.

_Enforcement._ Architecture tests run first in CI, because they are the cheapest.

| Rule                                                                                                                                                 | Checked by                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `core` imports nothing from Node, React, Electron, the DOM or another workspace package; the renderer no Electron or Node; the main process no React | dependency-cruiser; the DOM by the type checker              |
| The preload reaches no core code, directly or through another file, because a library the core uses may need Node                                    | dependency-cruiser                                           |
| Fluent UI is imported only under `renderer/src/ui/fluent/`                                                                                           | dependency-cruiser                                           |
| Only a startup list and the core's `index.ts` import from `modules/`; `shared/` never does; a module reads another only through its `published.ts`   | dependency-cruiser                                           |
| Unit tests import no Electron, Playwright or Node module that reaches the real file system, network or processes                                     | dependency-cruiser; subtler I/O (a global `fetch`) in review |
| Each test file is in the right place and named in three levels                                                                                       | An architecture test                                         |
| Every rule in `.dependency-cruiser.cjs` has a fixture that breaks it, so no rule ships unproven                                                      | An architecture test                                         |

## Lint

Lint runs with warnings as errors. Besides the published rules, `tools/eslint` adds the file header, the purpose comment under it and the longest comment allowed ([project-standards.md](../../project-standards.md#comments)), and the core may not use `parseFloat`, so money is never a float.

## Driving the app

1. _The core without a window._ Unit and integration tests run the real commands, lock guard and file format in plain Node, with no display.
2. _The real app through Playwright._ Tests drive the exact release binary, with no extra build:

```mermaid
%%{init: {"sequence": {"boxTextMargin": 20}, "themeCSS": ".loopText, .sectionTitle { text-anchor: start; } .labelText { transform: translate(0, -7px); } .loopText { transform: translate(-422px, 21px); } .sectionTitle { transform: translate(-397px, -15px); } .messageText:nth-of-type(5) { transform: translate(174px, 0); } .messageText:nth-of-type(6) { transform: translate(174px, 0); }"}}%%
sequenceDiagram
    participant T as Test process
    participant G as Main process guard
    participant A as Packaged app
    participant P as Playwright
    T->>G: start the release binary<br/>with --remote-debugging-pipe
    alt no FOLIO_AUTOMATION=1
        G-->>T: refuse and exit
    else it is set
        G->>A: open the window
        T->>P: relay the pipe to a loopback<br/>socket the test owns
        P->>A: find controls by role, name or test id, and act
        P->>A: window.__folio: getState, navigate, settled
        A-->>P: page state as JSON, save status included
    end
```

3. _A real window on each OS._ On Windows and macOS runners, end-to-end tests visit every page, read its state and take screenshots. Comparing them with baselines is planned ([Regression suite](../../plans/regression-suite.md), milestone 3), one set per OS because fonts and rendering differ.

_The guard_ refuses `--remote-debugging-*`, `--remote-allow-origins` and `--inspect*`. No fuse turns Chromium's own switches off, so the app checks for them itself; the Node inspect fuse is off in release builds as well.

_What only automation switches on._ Without `FOLIO_AUTOMATION=1` none of these does anything:

| Hook                           | Lets a test                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `window.__folio`               | Read page state, change page and wait for it to settle                                                                    |
| `FOLIO_AUTOMATION_DIALOG_PATH` | Answer every file dialog                                                                                                  |
| `FOLIO_AUTOMATION_OPEN_PATH`   | Answer the open dialog with other paths, separated like the system's `PATH`                                               |
| Menu commands                  | Describe the native menu and click an item                                                                                |
| Window close                   | Close the window the way its close button does, to reach the close prompt; a page's own `window.close()` skips that event |
