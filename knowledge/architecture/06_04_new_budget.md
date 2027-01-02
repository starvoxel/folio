---
section: '06.04'
title: 'Set up a new budget'
lifecycle: published
tags: [runtime, setup]
key_files:
  - packages/renderer/src/setup/setup-launcher.tsx
  - packages/renderer/src/setup/setup-dialog.tsx
  - packages/renderer/src/setup/setup-flow.ts
  - packages/renderer/src/setup/setup-draft.ts
  - packages/renderer/src/session/document-controller.ts
  - packages/renderer/src/modules/household/register.ts
  - packages/core/src/commands/setup-commands.ts
---

> From New in the menu to a saved, open budget file.

```mermaid
sequenceDiagram
  actor person as Person
  participant dialog as Setup dialog
  participant controller as Document controller
  participant session as File session
  person->>dialog: New, then the screens
  person->>dialog: finish, or close
  dialog->>controller: name, modules, commands
  controller->>session: create
  session-->>person: where to save?
  alt cancelled
    session-->>dialog: nothing made
  else location chosen
    session-->>controller: empty file, locked and backed up
    controller->>controller: apply the commands
    controller->>session: save, trigger "setup"
    session-->>dialog: saved, or why not
  end
```

- The screens are name and modules, accounts, and those each module adds ([05.02 Module host and modules](05_02_modules.md)); Household adds categories and import.
- Closing the dialog keeps what was entered and still makes the file (S1.11). Cancelling the location after closing ends setup; after finishing, the dialog stays.
- A finished screen is recorded in the file, except name and modules.
- If the file cannot be made, the dialog stays and says why.
- If the first save fails, the budget stays open and trying again does not ask for the location. _Limit._ Trying again saves what was first entered; later changes in the dialog are ignored.
- What creating writes is in [06.02 Open, save and close](06_02_open_save_close.md#creating-and-opening).
