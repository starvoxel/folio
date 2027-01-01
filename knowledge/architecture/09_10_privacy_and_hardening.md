---
section: '09.10'
title: 'Privacy and renderer hardening'
lifecycle: published
tags: [decisions, privacy, electron]
key_files:
  - apps/desktop/src/main/hardening.ts
  - apps/desktop/src/main/protocol.ts
---

> Decisions AD-18. The list of all decisions is in [section 9, Architecture Decisions](09_architecture_decisions.md).

## AD-18. The renderer is hardened and privacy is checked in CI

_Context._ Nothing may leave the computer unless the household opts in (H1.12). Electron removes most of Chromium's background services but not all. The selection spike found one leak that a documented hardening set did not prevent: Chromium requested a spellcheck dictionary from Google's CDN.

_Decision._ Block requests in layers, switch off what the layers cannot see, and prove it with a capture.

How it works is in [08.04 Security and privacy](08_04_security_privacy.md).

_Consequences._ Linux is captured although it is not shipped, because it gives the strongest evidence; it does not replace the Windows and macOS checks. An Electron update can add request types, so the capture must stay in CI and a person must read each report.
