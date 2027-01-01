---
section: '09'
title: 'Architecture Decisions'
lifecycle: published
tags: [decisions, adr]
key_files: []
---

> The architecture decisions, each with its reason and what it costs. Numbering is stable and never reused. Each section states how things are now; earlier wording is in git history.

| ID                                                                                                     | Decision                                                      | Status                              |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- | ----------------------------------- |
| [AD-1](09_01_core_model_and_rules.md#ad-1-the-whole-file-lives-in-memory)                              | The whole file lives in memory                                | Accepted                            |
| [AD-2](09_05_budget_file.md#ad-2-the-budget-file-is-a-zip-of-json-and-jsonl-parts)                     | The budget file is a zip of JSON and JSONL parts              | Accepted                            |
| [AD-3](09_01_core_model_and_rules.md#ad-3-one-classification-entry-point-frozen-at-close)              | One classification entry point, frozen at close               | Accepted                            |
| [AD-4](09_02_commands_and_undo.md#ad-4-every-change-is-a-command-checked-by-one-lock-guard)            | Every change is a command, checked by one lock guard          | Accepted                            |
| [AD-5](09_02_commands_and_undo.md#ad-5-undo-replays-month-tagged-change-sets)                          | Undo replays month-tagged change sets                         | Accepted                            |
| [AD-6](09_01_core_model_and_rules.md#ad-6-transactions-have-lines)                                     | Transactions have lines                                       | Accepted                            |
| [AD-7](09_01_core_model_and_rules.md#ad-7-money-dates-and-ids-have-their-own-types)                    | Money, dates and ids have their own types                     | Accepted                            |
| [AD-8](09_01_core_model_and_rules.md#ad-8-import-is-a-pipeline-of-pure-stages)                         | Import is a pipeline of pure stages                           | Accepted                            |
| [AD-9](09_01_core_model_and_rules.md#ad-9-rules-run-in-a-computed-order)                               | Rules run in a computed order                                 | Accepted                            |
| [AD-10](09_11_logging_and_audit.md#ad-10-an-audit-log-not-event-sourcing)                              | An audit log, not event sourcing                              | Accepted; details at implementation |
| [AD-11](09_05_budget_file.md#ad-11-settings-split-between-file-and-machine)                            | Settings split between file and machine                       | Accepted                            |
| [AD-12](09_06_backups_and_locking.md#ad-12-backups-lock-file-and-on-disk-change-check)                 | Backups, lock file and on-disk change check                   | Accepted                            |
| [AD-13](09_08_ui_and_structure.md#ad-13-charts-are-echarts-behind-chart-models)                        | Charts are ECharts behind chart models                        | Accepted                            |
| [AD-14](09_08_ui_and_structure.md#ad-14-package-layout-ui-state-and-testing)                           | Package layout, UI state and testing                          | Accepted                            |
| [AD-15](09_08_ui_and_structure.md#ad-15-the-design-system-is-fluent-ui-react-v9-behind-app-components) | The design system is Fluent UI React v9 behind app components | Accepted                            |
| [AD-16](09_09_stack_testing_packaging.md#ad-16-testing-and-drivability-without-a-network-port)         | Testing and drivability without a network port                | Accepted                            |
| [AD-17](09_09_stack_testing_packaging.md#ad-17-electron-with-typescript-is-the-stack)                  | Electron with TypeScript is the stack                         | Accepted                            |
| [AD-18](09_10_privacy_and_hardening.md#ad-18-the-renderer-is-hardened-and-privacy-is-checked-in-ci)    | The renderer is hardened and privacy is checked in CI         | Accepted                            |
| [AD-19](09_07_host_interface.md#ad-19-the-platform-is-one-interface-hostapi-and-filestore)             | The platform is one interface: HostApi and FileStore          | Accepted                            |
| [AD-20](09_09_stack_testing_packaging.md#ad-20-windows-and-macos-packaging-unsigned-no-auto-update)    | Windows and macOS packaging, unsigned, no auto-update         | Accepted                            |
| [AD-21](09_08_ui_and_structure.md#ad-21-layouts-are-chosen-by-form-factor-profile-and-width-class)     | Layouts are chosen by form-factor profile and width class     | Accepted                            |

How the app is built is in [section 5, Building Block View](05_building_blocks.md). The decisions are grouped by domain, from the core outwards: [09.01 core model and rules](09_01_core_model_and_rules.md), [09.02 commands and undo](09_02_commands_and_undo.md), [09.03 shared records and the household module](09_03_shared_records_and_household.md), [09.04 modules and the registry](09_04_modules.md), [09.05 the budget file](09_05_budget_file.md), [09.06 saving, locks and backups](09_06_backups_and_locking.md), [09.07 the host interface and the file session](09_07_host_interface.md), [09.08 package layout, UI and layouts](09_08_ui_and_structure.md), [09.09 stack, testing and packaging](09_09_stack_testing_packaging.md), [09.10 privacy and renderer hardening](09_10_privacy_and_hardening.md) and [09.11 the audit log and diagnostic logging](09_11_logging_and_audit.md).
