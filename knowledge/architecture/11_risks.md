---
section: '11'
title: 'Risks and Technical Debt'
lifecycle: published
tags: [risks, dependencies]
key_files:
  - apps/desktop/src/main/debug-guard.ts
  - .github/workflows/privacy-capture.yml
  - tests/e2e/support/socket-sampler.ts
---

> Risks still open, with what we have decided about each. A risk that a decision, a lint rule or CI already handles is not listed; its owning section says how.

ROAM: **R**esolved (gone, so not listed), **O**wned (a plan will act on it), **A**ccepted (we live with it), **M**itigated (reduced, some is left). Gaps in the numbers are risks that were removed.

| #   | Risk                                                                                                                                                                        | Likelihood / impact | ROAM      | Why, or what happens next                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | Memory and size: about 160 MB on Windows to 440 MB on Linux after scrolling a 10,000-row grid; installers of 100 to 126 MB (spike figures, not the current app)             | Certain / low       | Accepted  | The price of Electron (AD-17); about 270 MB is the framework. No budget is set yet                                                                                             |
| R2  | Electron ships a major roughly every two months, and an update can break the app without a test noticing                                                                    | Certain / medium    | Owned     | [Regression suite](../../plans/regression-suite.md): the scenarios run on each pull request, but screenshots are not compared yet. Until then a person checks each update      |
| R4  | The privacy capture has blind spots: Windows and macOS sample sockets once a second, and a change outside its path list runs no capture                                     | Medium / medium     | Mitigated | Sampling: a Linux capture sees every attempt, and each report lists its limits (AD-18). Still open: the path list lacks `main.ts` (#244)                                       |
| R5  | Something attaches a debugger before the guard runs, because Chromium parses its flags first                                                                                | Low / medium        | Owned     | A test of that window ([Electron foundations](../../plans/electron-foundations.md), milestone 4)                                                                               |
| R6  | Screen readers are only partly served: Windows reports every row of a large grid, Linux and macOS only the rendered ones, and NVDA announced no "selected" in one crude run | Certain / medium    | Accepted  | Rows have accessible names ([08.06 UI and layouts](08_06_ui_layouts.md#the-design-system)); more polish comes later                                                            |
| R12 | Unsigned installers make SmartScreen and Gatekeeper warn on first run                                                                                                       | Certain / low       | Accepted  | Household only in v1, with written instructions to come (AD-20; [Electron foundations](../../plans/electron-foundations.md), milestone 6). Look again before any wider sharing |
| R14 | A web build changes the privacy model: requests exist, and Chromium's IPv6 check appears with them                                                                          | Low / high          | Owned     | Only a read-only check is planned; a request log must show no upload ([Electron foundations](../../plans/electron-foundations.md), milestone 5)                                |
| R15 | The planned audit log only ever grows                                                                                                                                       | Certain / low       | Accepted  | Retention is decided when the log is built; no plan covers it yet                                                                                                              |
| R16 | Real computers are unmeasured: every figure came from CI runners with no GPU                                                                                                | Medium / medium     | Accepted  | No performance budget is final until real machines are measured. No plan covers that yet                                                                                       |

## Technical debt

| Debt                                                                             | Effect                                                                           | Detail                                                                                     |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| A carried module's commands are still accepted                                   | What they add is lost at the next save                                           | [08.03 Read, carry or refuse](08_03_module_rules.md#read-carry-or-refuse)                  |
| Trying again after setup's first save failed ignores later changes in the dialog | The file is saved without them                                                   | [06.04 Set up a new budget](06_04_new_budget.md)                                           |
| The delete command is not told about carried modules                             | An account only such a module refers to can be deleted                           | [08.03 Modules in one file](08_03_module_rules.md#modules-in-one-file)                     |
| Commands do not check that their module is on                                    | A switched-off module's records can still change, and some screens still show it | [08.03 Switching a module on and off](08_03_module_rules.md#switching-a-module-on-and-off) |
| A typed or removed observation is tagged `global`, not with its month            | The undo history needs the tag first                                             | [08.02 Undo](08_02_commands_undo_audit.md#undo)                                            |
