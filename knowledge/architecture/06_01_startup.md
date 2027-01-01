---
section: '06.01'
title: 'Startup'
lifecycle: published
tags: [runtime, host, modules]
key_files:
  - apps/desktop/src/main/main.ts
  - packages/renderer/src/main.tsx
  - packages/renderer/src/app/mount-app.tsx
  - packages/renderer/src/app/app.tsx
  - packages/core/src/startup.ts
  - packages/renderer/src/ui-startup.ts
---

> How the app starts: hardening first, then the window, then the page.

## The main process

```mermaid
flowchart TD
  start["main.ts runs"] --> packaged{"Packaged build?"}
  packaged -->|"no, development"| dev["Read .env,<br/>log to logs-dev,<br/>unredacted log if asked"]
  packaged -->|yes| release["No .env,<br/>log to logs,<br/>never unredacted"]
  dev --> handlers["Set up the logger<br/>and error handlers"]
  release --> handlers
  handlers --> refused{"Debugging switch without<br/>FOLIO_AUTOMATION=1?"}
  refused -->|yes| stop["Exit"]
  refused -->|no| harden["Harden, and declare<br/>the app protocol"]
  harden --> ready["App ready"]
  ready --> ipc["Lock down requests, serve the page,<br/>register the IPC handlers"]
  ipc --> window["Set the menu,<br/>open the window"]
```

A failure after the app is ready is logged and ends the app.

## The page

```mermaid
sequenceDiagram
  participant page as main.tsx
  participant mount as mountApp
  participant host as HostApi
  participant app as App
  page->>mount: the bridge and the root element
  mount->>host: getInfo
  host-->>mount: form factor, input, automation
  mount->>mount: app store, document controller
  mount->>app: render
  app->>host: load the machine settings
```

Without the bridge the page says it cannot start. The automation hook is installed only when the host reports automation (AD-16).

## Modules

Each half starts its modules once, when its startup list is first imported: `core/src/startup.ts` and `renderer/src/ui-startup.ts` ([05.02 Module host and modules](05_02_modules.md)). A clashing or malformed module throws, and the app does not start.
