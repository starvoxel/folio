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

1. _The file is a document, held in memory._ Opening loads everything into an immutable model; Save writes all of it atomically (AD-1, AD-2). The file format is a replaceable adapter.
2. _Every change is a command that produces a month-tagged change set._ One lock guard refuses any that touch a locked month (AD-4). Undo, dirty tracking, lookup indexes and the audit log all read the same change sets (AD-5, AD-10).
3. _One classifier decides how every line counts, and closing freezes its answer._ A line is income, spending, savings, a neutral transfer or excluded (AD-3, AD-6). Open months are classified live. Locked months are read from stored results, so they cannot drift even when the app's own code changes.
4. _The domain knows nothing about the UI or the host._ `core` is plain TypeScript, so it runs unchanged in the desktop app, in Node tests and in a browser (AD-14, AD-19).
5. _The platform is one interface._ The renderer reaches the operating system only through `HostApi` (AD-19), which also reports the form factor and input style. Layouts are picked from those and the window's width class, and screens hold no layout code (AD-21).
6. _The running app is drivable by machine._ Playwright drives the exact release binary through a debugging pipe, so agents and CI test it without a network port (AD-16).
7. _Privacy is checked, not assumed._ The renderer is sandboxed, Electron's phone-home paths are off, and a CI capture verifies that nothing leaves the machine (AD-18).

| Idea         | Built                                                                                                      | Planned                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1 Document   | Open, edit, save, autosave, encoding in a worker, discard on close                                         | Undo that survives saving                                                            |
| 2 Commands   | Commands, change sets and their inverse, the lock guard, dirty tracking                                    | Undo history, dropping a closed month's parts from it, lookup indexes, the audit log |
| 3 Classifier | The classifier; no view reads it yet                                                                       | Closing and stored results                                                           |
| 4 Domain     | Accounts, categories, CSV import, transfer pairs, the rules engine (nothing calls it yet), the file format | Rule commands and rules on import                                                    |
| 5 Platform   | The Electron host and a mock                                                                               | A read-only browser host; a server-backed `FileStore`                                |
| 6 Drivable   | All of it                                                                                                  |                                                                                      |
| 7 Privacy    | All of it                                                                                                  |                                                                                      |

## Solution structure

An arrow means "imports", and a dashed one is planned. The [dependency rules](../../.dependency-cruiser.cjs) fail an import in the opposite direction.

```mermaid
flowchart TD
  web["apps/web<br/>read-only browser host"]
  desktop["apps/desktop<br/>Electron main process,<br/>preload, packaging"]
  renderer["packages/renderer<br/>screens, layout,<br/>file session"]
  host["packages/host-api<br/>HostApi, FileStore,<br/>a mock"]
  core["packages/core<br/>domain, commands,<br/>file format"]
  web -.-> renderer
  web -.-> host
  desktop ---|"ships the build of"| renderer
  desktop --> host
  desktop --> core
  renderer --> host
  renderer --> core
```

- Fluent UI is imported only under `renderer/src/ui/fluent/` (AD-15).
- `tools/` holds the project's lint rules and the privacy-capture analyzers; `scripts/` holds the Node install, the git hooks and the install-policy check.
- Unit tests sit next to the code as `*.test.ts`. The other kinds are in `tests/integration/`, `tests/architecture/` and `tests/e2e/` ([project-standards.md](../../project-standards.md)).

## Technology choices at a glance

What each package is for is in [02_01_stack.md](02_01_stack.md).

| Concern       | Choice                                                                         | Decision     |
| ------------- | ------------------------------------------------------------------------------ | ------------ |
| Stack         | Electron with React and TypeScript                                             | AD-17        |
| File format   | Zip of JSON and JSONL parts, with checksums, validated on the way in           | AD-2         |
| Money         | Integer cents in a branded type; arithmetic throws instead of losing precision | AD-7         |
| UI state      | A core store read through `useSyncExternalStore`; thin components              | AD-14        |
| Design system | Fluent UI React v9 behind app components; TanStack Virtual for long tables     | AD-15        |
| Charts        | ECharts behind chart models (chosen, not installed)                            | AD-13        |
| Host boundary | `HostApi` and `FileStore`                                                      | AD-19        |
| Testing       | Vitest, fast-check, dependency-cruiser and Playwright                          | AD-14, AD-16 |
| Privacy       | Hardened renderer, fuses, a deny-all request filter and a CI network capture   | AD-18        |
| Packaging     | Windows installer and macOS disk image, unsigned, no auto-update               | AD-20        |
