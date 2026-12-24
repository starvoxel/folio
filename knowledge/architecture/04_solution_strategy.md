---
section: '04'
title: 'Solution Strategy'
lifecycle: draft
tags: [strategy]
key_files:
  - packages/core/src/index.ts
  - packages/core/src/commands/lock-guard.ts
  - packages/renderer/src/session/budget-document.ts
  - packages/host-api/src/host-api.ts
  - packages/host-api/src/mock-host.ts
  - packages/renderer/src/app/mount-app.tsx
  - packages/renderer/src/ui/fluent/index.ts
  - apps/desktop/src/main/main.ts
  - apps/desktop/src/main/hardening.ts
  - .dependency-cruiser.cjs
  - tests/e2e/support/launch-app.ts
---

> The handful of ideas the rest of the design follows from. Each links to its decision in [09_architecture_decisions.md](09_architecture_decisions.md).

## The core ideas

Each idea says what is built and what is planned.

1. _The file is a document, held in memory._ Opening a file loads everything into an immutable in-memory model. Edits change the model, and Save writes all of it atomically to a zip of JSON/JSONL parts (AD-1, AD-2). The file format stays a replaceable adapter. _Built:_ open, edit, dirty tracking, atomic save, the format codec, manual save and autosave as a timed Save, encoded in a worker so it never blocks the page, and discard on close. _Planned:_ undo history that survives saving.

2. _Every change is a command that produces a month-tagged change set._ One object per change carries before and after values, each tagged with the month it belongs to, or "global". The single lock guard refuses any that touch a locked month (AD-4). Undo replays change sets backwards and, when a month closes, drops only that month's parts (AD-5). Dirty tracking, lookup indexes and the audit log read them too (AD-10). _Built:_ commands, change sets, inverting a change set, the lock guard and dirty tracking. _Planned:_ the undo history (including dropping a closed month's parts), lookup indexes and the audit log.

3. _One classification entry point decides how every line counts, and its output is frozen at close._ The classifier asks the owning areas in a fixed order whether each transaction line is income, spending, savings, a neutral transfer, or excluded (AD-3, AD-6). Open months are classified live. Closing a month stores the results, and reports on locked months read the stored data, so those months cannot drift, even when the app's own code changes. _Planned:_ closing and stored results are not built, and no view reads the classifier yet.

4. _The domain knows nothing about the UI or the host._ The `core` package is plain TypeScript with no Node, DOM or Electron imports, so it runs unchanged in the desktop app, in plain Node tests, and in a browser (AD-14, AD-19). Tests enforce the boundary. _Built in `core`:_ money and dates, the budget model and settings, the household module's accounts and category templates, CSV import, the classifier, transfer pair suggestions (on import and on demand) and decisions, the rules engine (nothing calls it yet), commands, change sets and the lock guard, the part definitions of the net-worth module, the file format, and the store. _Planned:_ rule commands and rules on import, the undo history and the audit log.

5. _The platform is one interface._ The renderer reaches the operating system only through a `HostApi` (dialogs, file reads and atomic writes, locks, backups, menus, drops, a guard that holds the app's close for the page, and a closed list of file events for the log) and reports the form-factor profile and input style. The renderer picks a layout from that profile and the measured width class, and screens hold no layout code (AD-21). Electron implements it for the desktop and a mock implements it for tests. _Planned:_ a browser implementation for a read-only web build, and a server-backed store as another `FileStore` behind the same door (AD-19).

6. _The running app is drivable by machine._ Playwright drives the exact release binary through a debugging pipe, and the same core runs in plain Node tests without a window, so agents and CI can test both without clicking pixels or opening a network port (AD-16).

7. _Privacy is checked, not assumed._ The renderer is sandboxed with no remote content, Electron's phone-home paths are switched off, and a CI capture verifies that nothing leaves the machine whenever the Electron version, the lockfile, the hardening or the capture changes (AD-18).

## Solution structure

```
folio/
├── packages/
│   ├── core                   domain, budget model, commands, change sets, lock guard, file format, store
│   ├── host-api               the HostApi and FileStore interfaces, plus an in-memory mock
│   └── renderer               React app: screens, layout, file session, app components
│       └── src/ui/fluent/     the only place Fluent UI types appear
├── apps/
│   ├── desktop                Electron main process, preload bridge, hardening, packaging
│   └── web                    (planned) read-only browser host for the same renderer
├── tools/
│   ├── eslint                 the project's lint rules
│   └── privacy-capture        analyzers and the Linux capture script for the network capture
├── scripts/                   Node install, hooks and the install-policy check
└── tests/
    ├── integration/           real disk, a real browser engine for the renderer, loopback
    ├── architecture/          structural rules of the codebase
    └── e2e/                   Playwright against the packaged app
```

Unit tests sit next to the code they test as `*.test.ts`. The scaffold plan ([app-scaffold.md](../../plans/app-scaffold.md)) fixes the exact package names and tooling.

## Technology choices at a glance

| Concern       | Choice                                                                                                                      | Decision     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Stack         | Electron with React and TypeScript; Windows and macOS first; web later                                                      | AD-17        |
| File format   | Zip of JSON and JSONL parts with a manifest (modules and versions) and checksums; fflate; schema validation at the boundary | AD-2         |
| Money         | Integer cents in a branded type, with checked arithmetic that throws instead of losing precision                            | AD-7         |
| UI state      | A core store read through `useSyncExternalStore`; components stay thin                                                      | AD-14        |
| Design system | Fluent UI React v9, behind app components                                                                                   | AD-15        |
| Tables        | TanStack Virtual with Fluent table markup                                                                                   | AD-15        |
| Charts        | ECharts behind chart models (chosen, not installed)                                                                         | AD-13        |
| Host boundary | `HostApi` and `FileStore`; Electron and mock implementations; a browser one is planned                                      | AD-19        |
| Testing       | Vitest (unit, integration), fast-check, dependency-cruiser (architecture), Playwright (end-to-end)                          | AD-14, AD-16 |
| Privacy       | Hardened renderer, fuses, deny-all requests, a CI network capture when the Electron version, lockfile or hardening changes  | AD-18        |
| Packaging     | Windows installer and macOS disk image, unsigned for the household; no auto-update                                          | AD-20        |
