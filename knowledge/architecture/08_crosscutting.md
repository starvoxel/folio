---
section: '08'
title: 'Crosscutting Concepts'
lifecycle: published
tags: [crosscutting]
key_files: []
---

> Rules that cut across building blocks.

| Concept                                                        | Covers                                                |
| -------------------------------------------------------------- | ----------------------------------------------------- |
| [08.01 Domain model](08_01_domain_model.md)                    | Value types, records and balances                     |
| [08.02 Commands, undo and audit](08_02_commands_undo_audit.md) | The one path that changes the model                   |
| [08.03 Module rules](08_03_module_rules.md)                    | What every module may and may not do                  |
| [08.04 Security and privacy](08_04_security_privacy.md)        | Hardening, and proof that nothing leaves the computer |
| [08.05 Errors and logging](08_05_errors_logging.md)            | Logs that hold no financial or personal data          |
| [08.06 UI and layouts](08_06_ui_layouts.md)                    | State, design system, layouts and charts              |
| [08.07 Testing](08_07_testing.md)                              | Kinds of test, and driving the app                    |
| [08.08 Configuration](08_08_configuration.md)                  | Where each setting lives                              |

## Concerns covered elsewhere

| Concern                       | Where                                                                                                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Terms                         | [12 Glossary](12_glossary.md)                                                                                                                                                                                      |
| Processes                     | [06 Runtime](06_runtime.md)                                                                                                                                                                                        |
| Architecture patterns         | [04 Solution strategy](04_solution_strategy.md), [05.02 Module host and modules](05_02_modules.md)                                                                                                                 |
| Coding patterns               | [project-standards.md](../../project-standards.md)                                                                                                                                                                 |
| Validation and business rules | [08.02 The command path](08_02_commands_undo_audit.md#the-command-path), [08.04 Untrusted input](08_04_security_privacy.md#untrusted-input), [05.07 Household records](05_07_household_records.md)                 |
| Communication                 | [05.04 Desktop host](05_04_desktop_host.md)                                                                                                                                                                        |
| Concurrency                   | [06.02 When a save runs](06_02_open_save_close.md#when-a-save-runs), [06.02 Locking](06_02_open_save_close.md#locking)                                                                                             |
| Persistence                   | [05.03 Budget file codec](05_03_budget_file.md), [06.02 Open, save and close](06_02_open_save_close.md), [AD-1: The whole file lives in memory](09_01_core_model_and_rules.md#ad-1-the-whole-file-lives-in-memory) |
| Build, release and setup      | [07 Deployment](07_deployment.md), [02.02 Repository automation](02_02_repository_automation.md)                                                                                                                   |
| Disaster recovery             | [06.02 Backups](06_02_open_save_close.md#backups)                                                                                                                                                                  |

## Not applicable or not built

- _No server._ Clustering, scaling, high availability, batch processing and remote monitoring do not apply. The only observability is the [diagnostic log](08_05_errors_logging.md#diagnostic-logging).
- _Safety and standards._ Folio controls nothing physical and claims no safety or security standard.
- _Threat analysis._ None is written; the protections are in [08.04](08_04_security_privacy.md).
- _Reporting_ is planned ([reporting plan](../../plans/reporting.md)).
