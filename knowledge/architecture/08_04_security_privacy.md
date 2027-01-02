---
section: '08.04'
title: 'Security and privacy'
lifecycle: published
tags: [crosscutting, privacy, electron]
key_files:
  - apps/desktop/src/main/hardening.ts
  - apps/desktop/src/main/protocol.ts
  - apps/desktop/src/main/csp.ts
  - tools/privacy-capture/src/strace-analyzer.ts
  - tools/privacy-capture/run-linux.sh
  - tests/e2e/support/linux-capture.ts
  - tests/e2e/support/socket-sampler.ts
---

> The privacy and hardening rules. Why: [AD-18: The renderer is hardened and privacy is checked in CI](09_10_privacy_and_hardening.md#ad-18-the-renderer-is-hardened-and-privacy-is-checked-in-ci).

## Who can read the data

Folio has no accounts, sign-in or permissions. Neither the budget file nor its backups are encrypted, so anyone who can read them can read the household's finances; protecting them is left to the operating system.

## Blocking in layers

```mermaid
flowchart TD
  page["The page asks<br/>for something"] --> csp{"Content security policy:<br/>app's own files only,<br/>no connections"}
  csp -- refused --> stop["Blocked"]
  csp -- allowed --> filter{"Request filter:<br/>app protocol, devtools,<br/>data:, blob:"}
  filter -- anything else --> stop
  filter -- allowed --> local["Served from<br/>the app folder"]
  browser["Chromium's own<br/>services"] --> off["Switched off<br/>at the source"]
  browser --> notice["IPv6 check:<br/>no packet sent"]
```

## The rules

- _Renderer._ Context isolation on, Node integration off, the Chromium sandbox on, and a small preload bridge with schema-validated messages. No remote content.
- _Page._ The UI is served from a custom protocol with a strict content security policy and a new nonce on every load (`default-src 'none'`, `script-src 'self'`, `connect-src 'none'`; [csp.ts](../../apps/desktop/src/main/csp.ts) has it all). Nothing outside the app folder is served.
- _Refused outright._ Every permission request, permission check and device request; navigation and redirects away from the app; new windows; `<webview>`; and invalid certificates. An external link may only ever open on an explicit action by the person; no feature opens one yet.
- _Switched off at the source._ The crash reporter, the auto-updater and any update check are never started (AD-20). `--no-proxy-server` is set before the app is ready. `GOOGLE_API_KEY` and its sibling variables are removed from the environment.
- _Spellcheck_ is off **and** its language list is empty. The browser process makes the dictionary request, so it escapes the request filter; only the empty list stopped it.
- _Fuses._ Off: run-as-Node, `NODE_OPTIONS`, Node inspect arguments, extra file-protocol privileges. On: load only from the asar, asar integrity (worked on Windows in the spike; macOS untested), cookie encryption.
- _Dependencies._ [Install hardening](02_02_repository_automation.md#install-hardening), actions pinned to commit SHAs, and a licence check.

_Known notice._ Before every host-name resolution, even for an IP literal, Chromium runs an IPv6 reachability check: a UDP `connect()` to a public Google DNS address on port 443. It sends no packet, no flag switches it off, and it is absent while the app makes no request. The capture allows exactly this one.

## Untrusted input

Everything that comes from outside the code that uses it is checked where it arrives:

| Input                                      | Check                                                                   | Where                                                                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A message from the page                    | Refused unless its sender is the app page; the request is shape-checked | [05.04 Desktop host](05_04_desktop_host.md)                                                                          |
| A path named by the page                   | Only a path the person granted                                          | [05.04 Which paths the page may name](05_04_desktop_host.md#which-paths-the-page-may-name)                           |
| A budget file                              | Size limits, checksums and schemas                                      | [05.03 Budget file codec](05_03_budget_file.md)                                                                      |
| A bank statement and a provider profile    | Limits and schemas                                                      | [05.06 Statement import](05_06_import.md)                                                                            |
| A rule's pattern                           | A linear-time engine, with limits                                       | [05.07 Rules](05_07_household_records.md#rules)                                                                      |
| Machine settings                           | A bad value falls back to its default                                   | [AD-11: Settings split between file and machine](09_05_budget_file.md#ad-11-settings-split-between-file-and-machine) |
| A lock file, possibly from a synced folder | One that cannot be read counts as stale                                 | [06.02 Locking](06_02_open_save_close.md#locking)                                                                    |

## The capture

```mermaid
flowchart TD
  change["Change to a file on the<br/>workflow's path list"] --> pack["Package the app"]
  pack --> control["Positive control:<br/>make a real attempt"]
  control --> run["Launch the app, visit every<br/>page, five minutes idle"]
  run --> find{"Control seen, and nothing<br/>from the app but the<br/>known notice?"}
  find -- yes --> pass["Pass"]
  find -- no --> fail["Fail"]
  find --> report["Report with its limits,<br/>for a person to read"]
```

|          | Linux                                                                                                                                                                                    | Windows and macOS                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| How      | An isolated network namespace, with `strace` on every network call and `tcpdump`. A sink route, a permanent neighbour entry and a resolver that never answers make every attempt visible | The app's process tree is sampled once a second (`Get-NetTCPConnection`, `lsof`)                                                              |
| Control  | A process that connects to a non-routable address and looks up a name that does not exist                                                                                                | A process whose child connects to the runner's own non-loopback address, which also proves the process-tree walk                              |
| Can miss | No limit listed: every attempt is seen                                                                                                                                                   | Connections shorter than a second; on Windows, UDP peers; DNS lookups a system service makes for the app; helpers another service starts (R4) |

- The capture is its own workflow, so no required check waits on a path filter. The [workflow](../../.github/workflows/privacy-capture.yml) lists the paths.
- It fails on any non-loopback destination or outside DNS query except the known notice.
- `npm run test:capture` runs the scenario locally. The analyzers are pure modules with unit tests.

## Rules that live with their block

| Rule                                   | Home                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------- |
| Which paths the page may name          | [05.04 Desktop host](05_04_desktop_host.md#which-paths-the-page-may-name) |
| Limits on a budget file that is opened | [05.03 Budget file codec](05_03_budget_file.md)                           |
| Limits on an imported statement        | [05.06 Statement import](05_06_import.md)                                 |
| What a log line may hold               | [08.05 Errors and logging](08_05_errors_logging.md)                       |
