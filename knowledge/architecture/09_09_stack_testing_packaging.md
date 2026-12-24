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

_Context._ Folio starts on Windows and macOS. A read-only web version is very much wanted later, a server-backed store and a phone view after that, and the developer is willing to learn a new language. Memory matters but does not decide. Window-free and real-window testing by agents matters. The selection spike built the same slice in Avalonia (C#), Electron with TypeScript and Tauri and measured all three against fixed gates (research: [stack-decision-comparison.md](../research/stack-decision-comparison.md) and [ui-framework-comparison.md](../research/ui-framework-comparison.md); the slices remain on the `spike/slice-*` branches as read-only reference).

_Decision._ Build the desktop app with Electron, React and TypeScript, with the domain core in plain TypeScript (AD-14, AD-19).

_Why._

- The same renderer and core can serve a read-only web build with real DOM, and a mobile wrapper later, as one codebase. Tauri's slice ran the same renderer with 12 lines changed out of 873, which shows the UI is shell-independent.
- Playwright drives the exact release binary on Windows and macOS (AD-16), and the core runs in Node for window-free testing.
- The ecosystem is deep and replaceable: Electron (OpenJS Foundation project), Fluent UI React (Microsoft), ECharts (Apache), and a very large pool of TypeScript and React knowledge and examples.
- Chromium is bundled and pinned, so rendering and screenshot baselines move only when Electron is updated.

_Alternatives rejected._

- _Avalonia (C#)._ Lighter (about half the memory on Windows and Linux, a package a third of the size) and it passed every gate. Rejected because its browser target draws on a canvas with partial accessibility and a large download, so an accessible web version would be a second UI; because its UI ecosystem is thin (the DataGrid is deprecated, FluentAvalonia has one dominant maintainer); and because its platform layers cannot expose table semantics from application code. A later web build would have meant two codebases.
- _Tauri._ Measured, not lighter in memory on Linux and macOS and a few percent on Windows once every web-view process is counted, with the Windows WebView2 runtime connecting out while idle, WebKitGTK's sandbox off on Linux, and three different browser engines to test. Its installers are much smaller, which is the only clear win. A later move to Tauri stays cheap because the renderer is shell-independent.

_Consequences._ About 160 MB (Windows, private working set) to 440 MB (Linux, proportional) of memory after scrolling a 10,000-row grid, against 87 to 224 MB for Avalonia, and installers of 100 to 126 MB. Electron ships a new major roughly every two months, so updates are monthly work (AD-18). Privacy needs ongoing checks, not a one-time review. Money and dates need discipline in TypeScript (AD-7).

_Revisit when_ the web version is dropped, footprint becomes a priority (small machines, many instances), the privacy-check burden proves too high, or Tauri's bundled-Chromium runtime reaches a stable release.

## AD-16. Testing and drivability without a network port

_Context._ Agents and automated tests need to drive the running app and the domain logic, and check results, without clicking pixels. A loopback server inside the app was considered and rejected for v1: it would put a network listener in the shipped binary for little gain, because Chromium's debugging pipe covers the same ground.

_Decision._ Three layers, each usable on its own:

1. _The core without a window._ The core is plain TypeScript, so unit and integration tests (AD-14) run the real commands, lock guard and file format in a plain Node process on fixtures and temporary folders, with no display. That covers import, queries, close and reopen end to end at the domain level. A command-line tool over the core was considered and left out: Playwright covers the UI path and the tests cover the domain path, so a tool would add a package with little new coverage. It can be added if scripting a real `.folio` file by hand, batch operations or a headless service ever needs it, and it is not tied to mobile.
2. _The real app through Playwright._ Tests start the packaged release binary with `FOLIO_AUTOMATION=1`. That turns on a renderer hook, `window.__folio` (`getState`, `navigate`, `settled`), which returns structured page state as JSON (the save status included), and the test process attaches through Chromium's `--remote-debugging-pipe`, relayed by the test process, so no network port exists. The exact release binary is tested, with no extra build and no changes to production code for the drive itself. A main-process guard refuses `--remote-debugging-port`, `--remote-debugging-pipe`, `--remote-allow-origins` and `--inspect*` unless `FOLIO_AUTOMATION=1`, and the Node inspect fuse stays off in release builds. Playwright locates controls by role, name and `data-testid`.
3. _Real-window smoke and checks per OS._ On Windows and macOS runners, an end-to-end suite visits every page, reads state, takes screenshots, and compares them with per-OS baselines (fonts and rendering differ by OS, so baselines are never shared). The network-capture job of AD-18 runs on every Electron update.

_Consequences._ The release binary contains no automation server. With automation on, `FOLIO_AUTOMATION_DIALOG_PATH` answers every file dialog, and `FOLIO_AUTOMATION_OPEN_PATH`, when set too, the open dialog (several paths are separated like the system's `PATH`), so end-to-end tests can reach the file operations; without automation it does nothing. In the same way, with automation on the main process answers two menu commands (click an item by its labels, describe the menu), which the macOS end-to-end test uses to check the native menu, and a close of the window the way its close button makes it (a page's own `window.close()` skips the window's close event), which the saving test uses to reach the close prompt; without automation it registers no handler for them. A user who sets `FOLIO_AUTOMATION=1` on their own machine can drive their own app, which is the point of H1.17. The guard runs after Chromium starts parsing flags, so a very early attach is not covered; this window was not tested. Keyboard behaviour that depends on real focus (Tab order, dialog focus) is checked with real key events where the platform allows; synthetic key events through a driver do not move focus the way a user does. A guarded loopback server can be added later, if agents need to inspect release builds remotely, as its own decision with its own threat checks: loopback binding, a per-session token, a `Host` check, rejection of any `Origin` header, no CORS headers, no static files and size limits.

## AD-20. Windows and macOS packaging, unsigned, no auto-update

_Decision._ v1 is for the household only, so installers are unsigned: a Windows installer (NSIS) and a macOS disk image. Windows SmartScreen will warn about an unknown publisher, and macOS Gatekeeper will need a right-click Open (or the quarantine attribute removed) on first run. Signing and notarization need a paid certificate and a developer account; they are revisited if Folio is ever shared beyond the household.

There is no auto-update (H1.12). Updates are installed by hand. An opt-in, user-triggered "check for updates" that fetches a static version file is the only update mechanism that fits the privacy rule, and it is not in v1. The scaffold uses `@electron/packager` with `@electron/fuses` to produce the one app folder that the tests drive and that the installers wrap (decided 2026-11-13). The installer tool (NSIS and disk image, where the slice used `electron-builder`) is chosen with the install-experience work in the [Electron foundations plan](../../plans/electron-foundations.md).

_Linux, later._ A `.deb` first, built with electron-builder's default install script (it chooses the sandbox mode and installs an AppArmor profile on Ubuntu 24.04 and later); a CI job that installs the package and launches it without `--no-sandbox`; an AppImage only as a secondary format, because it cannot carry the profile and silently runs without the Chromium sandbox on those systems. X11 and Wayland and real GPUs need testing then; the CI runners have neither.

_Consequences._ The household must be told how to open the unsigned installers. Every Electron update means a new build for each OS.
