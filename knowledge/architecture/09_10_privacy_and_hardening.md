---
section: '09.10'
title: 'Privacy and renderer hardening'
lifecycle: published
tags: [decisions, privacy, electron]
key_files:
  - apps/desktop/src/main/hardening.ts
  - apps/desktop/src/main/protocol.ts
  - tools/privacy-capture/src/strace-analyzer.ts
  - tools/privacy-capture/run-linux.sh
  - tests/e2e/support/linux-capture.ts
  - tests/e2e/support/socket-sampler.ts
---

> Decisions AD-18. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-18. The renderer is hardened and privacy is checked in CI

_Context._ Nothing may leave the computer unless the household opts in (H1.12). Electron removes most of Chromium's background services but not all, and the selection spike found one default leak that a documented hardening set did not prevent: Chromium requested a spellcheck dictionary from Google's CDN.

_Decision._ Apply these from the first scaffold, and verify them with a capture:

- _Renderer._ Context isolation on, Node integration off, the Chromium sandbox on, a small preload bridge with schema-validated messages. The UI is served from a custom protocol with a per-load nonce and a strict content security policy (`default-src 'none'`, `script-src 'self'`, `connect-src 'none'`). No remote content. A deny-all request filter allows only the app protocol, devtools, `data:` and `blob:`. All permission requests, checks and device requests are denied. Navigation, redirects, new windows and `<webview>` are blocked, and external links open only on an explicit user action.
- _Process._ Never start the crash reporter. No auto-updater and no update check by default (AD-20). `--no-proxy-server` before the app is ready. Spellcheck is disabled and its language list set to empty; this is the only change that stopped the dictionary request, and the request escapes the deny-all filter. `GOOGLE_API_KEY` and its sibling variables are removed from the environment.
- _Fuses._ Run-as-Node off, Node options and Node CLI inspect arguments off in release builds, load-app-only-from-asar on, ASAR integrity on (worked on Windows in the spike; macOS untested), cookie encryption on, file-protocol privileges off.
- _Known notice._ Chromium runs an IPv6 reachability check (a UDP `connect()` to a public Google DNS address, port 443) before every host-name resolution, even for an IP literal. It sends no packet and no flag switches it off. It is absent while the app makes no request at all. When a feature makes requests (a server-backed store, an online lookup), it will appear and the capture allowlist must name it.
- _Capture._ A CI job runs the built app in an isolated network namespace on a Linux runner (the most rigorous setup: `strace` on every network syscall and `tcpdump`, with a sink route so an attempt would be seen, a positive control, and the DNS-name analyzer) through launch, every page and five minutes idle, and fails on any non-loopback `connect()` or external DNS query other than the known notice. It runs on every Electron update. Windows and macOS captures use per-process socket sampling; the Windows capture for Electron is not yet done (the Phase 2 plan). _Built._ The scenario is `tests/e2e/privacy-capture.e2e.ts`, run by `npm run test:capture` and by the `privacy-capture` workflow whenever the Electron version, the lockfile, the hardening or the capture itself changes (a separate workflow, so no required check waits on a path filter). On Linux, `tools/privacy-capture/run-linux.sh` builds the namespace (a veth pair with a permanent neighbour entry, so attempts are emitted and a resolver address that never answers), and the scenario runs the app under `strace -f -e trace=network` with `tcpdump` recording. The positive control is a process that connects to a non-routable address and looks up a name that does not exist; the run fails if either is not seen. Windows and macOS sample the app's process tree once a second (`Get-NetTCPConnection`, `lsof`) and use a control process whose child connects to the runner's own non-loopback address (so the process-tree walk is proved too), because the app refuses every outside request and so cannot navigate to one. The analyzers are pure modules in `tools/privacy-capture/src` with unit tests. Each report lists what the capture cannot observe, and is written to the job summary for a person to read.
- _Dependencies._ Dependency install scripts are blocked unless allowlisted (npm 12's `allowScripts`), new releases wait a minimum age (`min-release-age`), CI installs from the lockfile and verifies signatures, third-party actions are pinned to commit SHAs, and a licence check enforces MIT-or-equivalent. The settings are in the scaffold plan.

_Consequences._ The Linux capture job exists even though Linux is not a shipped platform, because it is the strongest evidence available; it does not replace Windows and macOS checks. Electron updates can add request types, so the capture must stay in CI and someone must read its output.
