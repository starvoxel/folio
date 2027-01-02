---
section: '09.07'
title: 'The host interface'
lifecycle: published
tags: [decisions, host, file]
key_files:
  - packages/host-api/src/host-api.ts
---

> Decisions AD-19. The list of all decisions is in [section 9, Architecture Decisions](09_architecture_decisions.md). What happens when a file is opened, saved and closed is in [06.02 Open, save and close](06_02_open_save_close.md).

## AD-19. The platform is one interface: HostApi and FileStore

_Context._ The renderer and the core must not depend on Electron, so the host can change without touching them. A dependency rule enforces it: only `apps/desktop` imports Electron.

_Decision._ The renderer reaches the operating system only through `HostApi`, defined in the `host-api` package and found at one global, `window.folioHost`. Budget storage sits behind the narrower `FileStore`, so the data source can change without touching the screens. The two interfaces and their implementations are drawn in [05.04 Desktop host](05_04_desktop_host.md#the-host-interfaces).

- _Browser host, planned, read-only_ ([Electron foundations](../../plans/electron-foundations.md), milestone 5). It reads a `.folio` file picked with a plain file input and parses it locally with no upload, so it works in every browser without the File System Access API. There is no save, no lock and no native menu there.
- _Where the core runs._ On the renderer's main thread, except the encoding of a save, which runs in a worker (H1.6.5). Opening still decodes on the main thread. Moving more into a worker stays possible because the core has no DOM or Node dependency.

_Consequences._ Every feature that touches the file system or the OS goes through the interface and has a mock. Electron does not implement reveal in folder yet. Replacing the shell means writing another `HostApi`, serving the page with its content-security nonce, hardening, the automation hook, packaging, and rebuilding the end-to-end and privacy-capture harnesses; the renderer and the core need no code change. The Tauri slice showed a second host can be written in about a hundred lines of Rust plus a thin adapter, which is the check that the boundary holds.
