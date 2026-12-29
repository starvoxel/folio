---
section: '03'
title: 'Context and Scope'
lifecycle: draft
tags: [context]
key_files:
  - apps/desktop/src/main/hardening.ts
  - apps/desktop/src/main/csp.ts
  - apps/desktop/src/main/lock-file.ts
  - .github/workflows/privacy-capture.yml
---

> What the app talks to: the people using it, the files it reads and writes, and test tooling. Nothing else in v1.

## Business context

```mermaid
flowchart LR
  person["Household member"] <-->|"desktop UI"| folio(["Folio<br/>no network access"])
  csv["Bank CSV exports"] -->|"read only"| folio
  tests["Test tooling<br/>and agents"] <-->|"debugging pipe"| folio
  folio <-->|"atomic save"| file[("Budget file<br/>.folio")]
  folio -->|"copies"| backups[("Backups")]
  folio <--> prefs[("Machine<br/>preferences")]
  folio -.-> lookup["Online merchant lookup"]
  folio <-.-> server["Household-hosted server"]
```

Dashed lines are ideas for later, not part of v1.

| Partner                 | What to know                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bank CSV exports        | Picked or dropped by the person, read locally, never uploaded                                                                                            |
| Budget file             | The household's entire data set, on the local disk or in a synced folder. A `.lock` file beside it warns when another computer has it open (AD-12)       |
| Backups                 | Rotated copies in the local app-data folder (AD-12)                                                                                                      |
| Machine preferences     | Settings of the person, not the household, in the local app-data folder (AD-11)                                                                          |
| Test tooling and agents | Only when the app is started for testing; the test process owns the pipe (AD-16)                                                                         |
| Online merchant lookup  | If ever added: opt-in, stored per budget file, and only with services that neither keep nor sell data                                                    |
| Household-hosted server | If ever added: a `FileStore` implementation (AD-19), opt-in and controlled by the household. The content security policy then allows exactly that origin |

## Technical context

- _Nothing comes in._ The app opens no network listener and has no automation port.
- _Nothing goes out._ The renderer's content security policy forbids requests, a deny-all filter backs it up, and a CI capture checks the built app whenever a change could alter its network behaviour (AD-18).
- _One known notice._ Before resolving any host name, Chromium runs a reachability check: a UDP `connect()` to a public DNS address. It sends no packet and cannot be switched off (AD-18).
- _Web build, planned._ It reads a `.folio` file the person picks and parses it in the browser, with no upload (AD-19).
