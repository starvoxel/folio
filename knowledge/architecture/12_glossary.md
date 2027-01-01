---
section: '12'
title: 'Glossary'
lifecycle: published
tags: [glossary]
key_files: []
---

> The domain and architecture terms the other sections use.

| Term                  | Meaning                                                                                                       | More                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Account               | A place money is held or owed that transactions belong to; its household settings are a separate record       | [08.01 Accounts and their household settings](08_01_domain_model.md#accounts-and-their-household-settings) |
| Audit log             | Permanent, append-only record in the file of what changed; never replayed (not yet written)                   | [08.02 The audit log](08_02_commands_undo_audit.md#the-audit-log)                                          |
| Budget file           | The `.folio` zip that holds one household's whole data set                                                    | [05.03 Budget file codec](05_03_budget_file.md)                                                            |
| Category              | How a line is filed; categories can be nested                                                                 | [05.07 Categories](05_07_household_records.md#categories)                                                  |
| Change set            | The parts a command changes, each tagged with a month or `global`; undo applies its inverse (undo is planned) | [05.01 Commands and change sets](05_01_core.md#commands-and-change-sets)                                   |
| Closed (locked) month | A month whose figures are frozen; no command may change it (closing is planned)                               | [08.02 The command path](08_02_commands_undo_audit.md#the-command-path)                                    |
| Command               | The only way to change the model                                                                              | [08.02 The command path](08_02_commands_undo_audit.md#the-command-path)                                    |
| Covered-through date  | The date of an account's latest posted transaction                                                            | [08.01 Balances and the starting balance](08_01_domain_model.md#balances-and-the-starting-balance)         |
| Host                  | What gives the renderer the operating system, through `HostApi` and `FileStore`                               | [05.04 The host interfaces](05_04_desktop_host.md#the-host-interfaces)                                     |
| Import draft          | What the preview shows and confirming applies                                                                 | [05.06 Statement import](05_06_import.md#staging)                                                          |
| Line                  | A part of a transaction with its own amount and category; lines sum to the transaction                        | [09.01 AD-6: Transactions have lines](09_01_core_model_and_rules.md#ad-6-transactions-have-lines)          |
| Lock file             | The `.lock` beside a budget file that says who has it open; unrelated to a locked month                       | [06.02 Locking](06_02_open_save_close.md#locking)                                                          |
| Lock guard            | The one check that refuses a change set touching a locked month                                               | [08.02 The command path](08_02_commands_undo_audit.md#the-command-path)                                    |
| Module                | A set of features and records that can be switched on in a file: Household, Net worth                         | [08.03 Module rules](08_03_module_rules.md)                                                                |
| Observation           | A dated value of an account or a net worth entry                                                              | [08.01 Observations](08_01_domain_model.md#observations)                                                   |
| Part                  | A record file listed in the budget file's manifest, owned by the shared core or a module                      | [05.03 Budget file codec](05_03_budget_file.md)                                                            |
| Pending transaction   | One the bank has not posted yet                                                                               | [05.07 Pending transactions](05_07_household_records.md#pending-transactions)                              |
| Provider profile      | How one bank's CSV export is read                                                                             | [05.06 Statement import](05_06_import.md)                                                                  |
| Rule                  | Conditions that put a line in a category                                                                      | [05.07 Rules](05_07_household_records.md#rules)                                                            |
| Setup step            | A screen of the new-budget dialog; the file records the finished ones                                         | [06.04 Set up a new budget](06_04_new_budget.md)                                                           |
| Starting balance      | An account's balance before its first imported transaction                                                    | [08.01 Balances and the starting balance](08_01_domain_model.md#balances-and-the-starting-balance)         |
| Transaction           | The bank's row                                                                                                | [08.01 Transactions and lines](08_01_domain_model.md#transactions-and-lines)                               |
| Transfer decision     | What the person said about money moving between accounts, such as confirming or dismissing a pair             | [05.07 Transfers](05_07_household_records.md#transfers)                                                    |
| Treatment             | How a line counts: income, spending, savings, neutral transfer or excluded                                    | [05.07 Classifying a line](05_07_household_records.md#classifying-a-line)                                  |
| Width class           | The band of the app's own width that picks a layout                                                           | [08.06 Layouts](08_06_ui_layouts.md#layouts)                                                               |
