---
section: '05.05'
title: 'Renderer'
lifecycle: published
tags: [structure, ui]
key_files:
  - packages/renderer/src/app/app.tsx
  - packages/renderer/src/session/budget-document.ts
  - packages/renderer/src/session/document-controller.ts
  - packages/renderer/src/session/open-budget.ts
  - packages/renderer/src/session/file-session.ts
  - packages/renderer/src/layout/resolve-layout.ts
  - packages/renderer/src/ui/fluent/index.ts
---

> What `packages/renderer` holds: the React app, the session that owns the open file and the design system behind app components.

## Overview Diagram

```mermaid
flowchart TD
  main["ui-startup.ts"] --> modules["modules/"]
  main --> host["module-host/"]
  app["app/<br/>shell and app state"] --> screens["screens/, accounts/,<br/>setup/, settings/"]
  app --> layout["layout/"]
  app --> ui
  modules --> app
  modules --> ui["ui/fluent/"]
  screens --> ui
  app --> session["session/"]
  modules --> session
  session --> core["core and<br/>host-api"]
```

The arrows show the main dependencies, not every import.

## Motivation

Screens stay thin and replaceable: logic sits in `core` or in pure modules, layout is chosen outside the screens and Fluent UI is contained (AD-14, AD-15, AD-21).

## Contained Building Blocks

| Folder                             | Holds                                                                                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `app/`                             | The root component, app state, menu commands, the save indicator and close prompt, test ids and the automation hook                                                                                          |
| `screens/`                         | The pages the app owns and the placeholder for pages with no screen yet                                                                                                                                      |
| `accounts/`, `setup/`, `settings/` | The account form, the setup dialog and the app's own settings                                                                                                                                                |
| `modules/`                         | The screens, dialogs and text each module adds ([05.02 Module host and modules](05_02_modules.md))                                                                                                           |
| `module-host/`                     | The host modules register their UI with                                                                                                                                                                      |
| `layout/`                          | Width classes and the layout lookup ([AD-21: Layouts are chosen by form-factor profile and width class](09_08_ui_and_structure.md#ad-21-layouts-are-chosen-by-form-factor-profile-and-width-class))          |
| `ui/fluent/`                       | The only code that imports Fluent UI ([AD-15: The design system is Fluent UI React v9 behind app components](09_08_ui_and_structure.md#ad-15-the-design-system-is-fluent-ui-react-v9-behind-app-components)) |
| `session/`                         | Opening, creating and saving files ([09.07 The host interface and the file session](09_07_host_interface.md))                                                                                                |

## Important Interfaces

### The open budget

`createBudgetDocument` holds the model of the open file in a core store. Screens read that store, change it only by dispatching commands (AD-4), and never see the file. What the save indicator shows:

```mermaid
stateDiagram-v2
    [*] --> Saved
    Saved --> Unsaved: a command succeeds
    Unsaved --> Saving: save
    Failed --> Saving: save again
    Saving --> Saved: written
    Saving --> Unsaved: edited meanwhile
    Saving --> Failed: refused or failed
```

A failure keeps showing until a save succeeds, so a refused save never looks clean.

`createDocumentController` holds the one open document and its save coordinator. When the first save of a new budget fails, the file stays open and unsaved, and `retrySave` writes it without asking for a location again. Pages follow the open budget through the `useOpenBudget` hook, which reports a command and a newly opened file alike.
