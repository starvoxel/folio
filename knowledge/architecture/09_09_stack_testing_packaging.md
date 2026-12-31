---
section: '09.09'
title: 'Stack, testing and packaging'
lifecycle: published
tags: [decisions, electron, testing]
key_files:
  - packages/renderer/src/app/automation.ts
  - apps/desktop/src/main/debug-guard.ts
  - apps/desktop/scripts/package.mjs
---

> Decisions AD-17, AD-16, AD-20. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-17. Electron with TypeScript is the stack

_Context._ Folio runs on Windows and macOS. A web version, then a server-backed store and a phone view, were wanted after that, and the developer was willing to learn a new language. Memory matters but does not decide; agents testing the app, with and without a window, does. The selection spike built the same slice in Avalonia (C#), Electron and Tauri and measured all three against fixed gates ([stack-decision-comparison.md](../research/stack-decision-comparison.md), [ui-framework-comparison.md](../research/ui-framework-comparison.md); the slices stay on the `spike/slice-*` branches for reference).

_Decision._ Build the desktop app with Electron, React and TypeScript, with the domain core in plain TypeScript (AD-14, AD-19).

|                      | Electron (chosen)                                                                                                                                    | Avalonia (rejected)                                                                                                | Tauri (rejected)                                                                               |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Web from the same UI | Yes, with real DOM                                                                                                                                   | No: its browser target draws on a canvas, with partial accessibility and a large download, so it needs a second UI | Yes                                                                                            |
| Testing              | Playwright drives the exact release binary on Windows and macOS (AD-16); the core runs in Node                                                       | Passed every gate                                                                                                  | Three browser engines to test                                                                  |
| Memory               | About 160 MB (Windows, private working set) to 440 MB (Linux, proportional) after a 10,000-row grid                                                  | 87 to 224 MB                                                                                                       | Not lighter on Linux and macOS, a few percent on Windows, with every web-view process counted  |
| Installer            | 100 to 126 MB                                                                                                                                        | A third of that                                                                                                    | Much smaller, its only clear win                                                               |
| Ecosystem            | Deep and replaceable: Electron (OpenJS Foundation), Fluent UI (Microsoft), ECharts (Apache), and a very large pool of TypeScript and React knowledge | Thin: the DataGrid is deprecated, FluentAvalonia has one main maintainer, table semantics cannot be exposed        | Shares the web ecosystem                                                                       |
| Rendering, privacy   | Chromium is bundled and pinned, so rendering moves only with an Electron update                                                                      |                                                                                                                    | The system web view: WebView2 connects out while idle, and WebKitGTK's sandbox is off on Linux |

_Consequences._ Electron ships a new major roughly every two months, so updates are monthly work, and privacy needs ongoing checks, not a one-time review (AD-18). Money and dates need discipline in TypeScript (AD-7). A later move to Tauri stays cheap: its slice ran the same renderer with 12 of 873 lines changed.

_Revisit when_ a web version is no longer wanted at all, footprint becomes a priority (small machines, many instances), the privacy checks prove too much work, or Tauri's bundled-Chromium runtime reaches a stable release.

## AD-16. Testing and drivability without a network port

_Context._ Agents and automated tests must drive the running app and the domain logic, and check results, without clicking pixels.

_Decision._ Three layers, each usable on its own:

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

3. _A real window on each OS._ On Windows and macOS runners, end-to-end tests visit every page, read its state and take screenshots. Comparing them with baselines is planned ([Electron foundations](../../plans/electron-foundations.md), milestone 4), one set per OS because fonts and rendering differ.

_The guard_ refuses `--remote-debugging-*`, `--remote-allow-origins` and `--inspect*`. No fuse turns Chromium's own switches off, so the app checks for them itself; the Node inspect fuse is off in release builds as well.

_What only automation switches on._ Without `FOLIO_AUTOMATION=1` none of these does anything:

| Hook                           | Lets a test                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `window.__folio`               | Read page state, change page and wait for it to settle                                                                    |
| `FOLIO_AUTOMATION_DIALOG_PATH` | Answer every file dialog                                                                                                  |
| `FOLIO_AUTOMATION_OPEN_PATH`   | Answer the open dialog with other paths, separated like the system's `PATH`                                               |
| Menu commands                  | Describe the native menu and click an item                                                                                |
| Window close                   | Close the window the way its close button does, to reach the close prompt; a page's own `window.close()` skips that event |

_Rejected._ A loopback server inside the app: a network listener in the shipped binary for little gain, because the pipe covers the same ground. A command-line tool over the core: Playwright covers the UI path and the tests cover the domain path.

_Consequences._

- The app listens on no port, and the release binary holds no automation server.
- A person who sets `FOLIO_AUTOMATION=1` on their own machine can drive their own app, which is the point of H1.17.
- The guard runs after Chromium starts parsing flags, so a very early attach is not covered. A test of that window is planned (Electron foundations, milestone 4; R5).
- Tab order and dialog focus are checked with real key events where the platform allows; a driver's synthetic keys do not move focus the way a person does.

_Revisit when_ scripting a real `.folio` file, batch operations or a headless service needs a command-line tool, or when agents must inspect release builds remotely. A loopback server would then need its own decision and threat checks: loopback binding, a per-session token, a `Host` check, no `Origin` header accepted, no CORS headers, no static files and size limits.

## AD-20. Windows and macOS packaging, unsigned, no auto-update

_Decision._ v1 is for the household only, so installers are unsigned: NSIS on Windows and a disk image on macOS. Neither is built yet.

```mermaid
flowchart LR
  build["Built app"] --> folder["One app folder<br/>@electron/packager,<br/>fuses set"]
  folder --> tests["End-to-end tests<br/>and privacy capture"]
  folder -.-> win["Windows installer"]
  folder -.-> mac["macOS disk image"]
```

- The tests drive the same app folder that the installers will wrap. The installer tool is chosen with the install work ([Electron foundations](../../plans/electron-foundations.md), milestone 6).
- SmartScreen will warn about an unknown publisher, and Gatekeeper will need a right-click Open (or the quarantine attribute removed) on first run, so the household must be told how to open them.
- There is no auto-update and no update check (H1.12). Updates are installed by hand, and every Electron update means a new build for each OS.

_Revisit when_ Folio is shared beyond the household: signing and notarization need a paid certificate and a developer account.
