---
section: '08.06'
title: 'UI and layouts'
lifecycle: published
tags: [crosscutting, ui, layout]
key_files:
  - packages/renderer/src/app/app.tsx
  - packages/renderer/src/app/money-label.ts
  - packages/renderer/src/app/month-label.ts
  - packages/renderer/src/ui/fluent/app-root.tsx
  - packages/renderer/src/ui/fluent/action-button.tsx
  - packages/renderer/src/ui/fluent/icon-button.tsx
  - packages/renderer/src/ui/fluent/data-table.tsx
  - packages/renderer/src/ui/fluent/item-table.tsx
  - packages/renderer/src/ui/fluent/virtual-table.tsx
  - packages/renderer/src/ui/fluent/table-styles.ts
  - packages/renderer/src/layout/resolve-layout.ts
  - packages/renderer/src/layout/layout-registry.ts
  - packages/renderer/src/app/layout-context.tsx
  - packages/renderer/src/settings/settings-section.ts
---

> The rules every screen follows. Why: [AD-13: Charts are ECharts behind chart models](09_08_ui_and_structure.md#ad-13-charts-are-echarts-behind-chart-models), [AD-15: The design system is Fluent UI React v9](09_08_ui_and_structure.md#ad-15-the-design-system-is-fluent-ui-react-v9-behind-app-components) and [AD-21: Layouts by form factor and width](09_08_ui_and_structure.md#ad-21-layouts-are-chosen-by-form-factor-profile-and-width-class).

## UI state

UI state lives in a store that components read through `useSyncExternalStore`. Components stay thin: logic that needs more than a trivial test belongs in `core` or in a small pure module in the renderer, and is unit tested.

## Text

What the person reads lives in one `messages` module for each area, as fixed sentences with simple parameters, never built up in a screen. There is one language and no localisation: amounts are written in dollars, such as `$1,250.50`, and dates in English, such as "December 18, 2026".

## Keyboard and accessibility

- Ctrl+S or Cmd+S saves. The macOS menu's own shortcuts are set in [menu-template.ts](../../apps/desktop/src/main/menu-template.ts).
- A long table scrolls from the keyboard ([Tables](#the-design-system)).
- _Limit._ Screen readers are only partly served ([R6](11_risks.md)).

## The design system

1. Fluent is imported only under `renderer/src/ui/fluent/`. Screens use the app components there: the shell, dialogs, banners, icons, tables and form controls. An architecture test enforces this.
2. Colours, spacing and type come only from Fluent tokens, never hard-coded. App tokens exist only where the prototype adds its own, such as status backgrounds.
3. One theme module sets the themes, the accent and the app tokens, and follows the system theme unless the person chose light or dark (H1.9). Charts read the same tokens and redraw on a theme change.

_Two traps in the root component:_

- Never put styles on `FluentProvider`. Fluent copies its class name onto the element that holds menus and dropdown lists, so a full-height background there covers the page and swallows every click.
- Never run a style hook in the component that renders the style provider. It would use the default style engine, whose style elements carry no CSP nonce and are blocked (AD-18).

_The Settings page_ always shows this computer's settings. While a budget is open, it also shows the sections of the modules that are on. A module registers a section with `addSettingsSection` ([05.02 Module host and modules](05_02_modules.md)); a section kept in the budget gets the model, the id source and a function that runs a command.

_Component mapping,_ from the prototype to Fluent UI React v9:

| Prototype                                               | Fluent UI React v9                                  |
| ------------------------------------------------------- | --------------------------------------------------- |
| NavigationView                                          | `NavDrawer` with nav items and a footer item        |
| Button (standard, accent)                               | `Button`, `appearance="primary"` for the main one   |
| ComboBox (month, filters, provider)                     | `Dropdown`, or `Combobox` where typing helps        |
| TextBox (search, notes, forms)                          | `Input`, `Textarea`                                 |
| ToggleSwitch (Full pass, month-end analysis, auto-open) | `Switch`                                            |
| ToggleButton (tabs and segment choices)                 | `ToggleButton`, or `TabList` where it is a real tab |
| InfoBar (status banners, toasts, warnings)              | `MessageBar`                                        |
| Dialogs (new file, import, reopen confirmation)         | `Dialog`                                            |
| Cards, tiles                                            | `Card`, or a container styled with card tokens      |
| Tables                                                  | Fluent `Table` markup; see below                    |
| Charts                                                  | ECharts behind chart models (AD-13)                 |

_Buttons._ Buttons with the same job look the same everywhere: `ActionButton` takes a `kind` that fixes its appearance and icon, and a button with no shared job must name an icon. Filled blue is reserved for the view's main action, at most one per view. A button inside a subsection that needs minor attention may opt in to a blue outline, unfilled (`emphasis="attention"`), a sibling of the red outline for risky actions. When to use which button is in [project-standards.md](../../project-standards.md#ui-design).

_Tables._ Fluent supplies the markup. TanStack Virtual draws only the rows in view where there can be thousands.

| Table                      | For                                                                                                         | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DataTable`                | Tens of rows that open something (Accounts)                                                                 | A plain table; the real button in the first cell opens the row (S1.16)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `ItemTable`                | Items being entered (setup)                                                                                 | A plain table with edit and remove buttons on each row, and a badge on the row being edited                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `VirtualTable`             | Thousands of rows, no selection (import preview, Transfers)                                                 | Sets `aria-rowcount` and `aria-rowindex`, measures each row, and takes focus itself so the arrow and page keys scroll it. A repeated row button names its item in its accessible name. A row's mark (`RowMarks`) is a few words. A short reason can sit under it; other details go in its tooltip, on hover and keyboard focus. A red mark is for a row that may be a mistake or fraud ("Check this"), a yellow one for anything else that needs attention. A cell's text can have such a tooltip too (`CellHint`), as a category does for the rule that chose it. Its `warning` tone matches the `WarningPanel` it sits in, which shows its focus outline |
| Transactions grid, planned | About 10,000 rows with sorting and selection ([categorization](../../plans/categorization.md), milestone 4) | `grid`, `row`, `gridcell` and `columnheader` roles; the scroll container takes focus and the arrow keys move the selection. Editing happens in a side panel, not in cells. Not a fully compliant ARIA grid (R6)                                                                                                                                                                                                                                                                                                                                                                                                                                            |

In every table, rows have accessible names. Every control in the app has a stable `data-testid`. Screen-reader behaviour is not polished (R6).

## Layouts

```mermaid
flowchart TD
  host["Host: form factor<br/>(desktop, web, tablet, phone)"] --> q1
  width["Width of the app's own<br/>root element"] --> wclass["Width class"]
  wclass --> q1{"Does the profile list<br/>this class or a<br/>narrower one?"}
  q1 -- yes --> near["The nearest one"]
  q1 -- no --> def["The profile's default"]
  near --> layout["Layout: navigation form,<br/>top bar, content column"]
  def --> layout
  input["Host: input style<br/>(pointer, hover)"] --> touch["Target size and<br/>hover rules"]
```

A profile with no layouts of its own uses desktop's. Only desktop has any today:

| Width class     | Starts at (CSS px) | Desktop layout                                                                                                      |
| --------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Compact, medium | 0, 600             | A drawer opened from the top bar, commands in an overflow menu, the month picker on its own row, full-width content |
| Regular         | 900                | The left pane, the full top bar, a 1240 px column                                                                   |
| Wide, ultrawide | 1600, 2560         | The same with a 1440 px column                                                                                      |

- _Width is measured in one place_, on the app's own root element rather than the window, so a split view or an embedding counts like a window. Regular starts at the minimum window width, so the narrower classes appear only when zoomed or embedded.
- _Form factor and input style are read once from the host_ (`HostInfo`, AD-19), never guessed from the width.
- _Input style is not a width matter._ Targets are 32 px for a pointer and 44 px for touch, so a narrow desktop window keeps pointer targets and a wide tablet keeps touch targets. No control uses the hover rule yet.
- _Screens describe content, shells arrange it._ dependency-cruiser keeps `screens/` from importing the layout modules, and a source check fails a screen with a media query, a width read, a class name or an inline style.
- _The lookup is pure_ and unit tested in `renderer/src/layout/`, with no React, Fluent or DOM (checked).
- _The shell is one component_ whose navigation form follows the layout, so an open dialog or other page state survives a resize across a threshold.

## Charts

_Not built; it comes with [Reporting](../../plans/reporting.md), milestone 2._

```mermaid
flowchart LR
  data["Monthly results"] -.-> model["Chart model<br/>series, colours,<br/>drill-down filters"]
  tokens["Design tokens"] -.-> model
  model -.-> chart["ECharts (SVG)"]
  model -.-> table["Table with the<br/>same numbers"]
  model -.-> legend["Legend rows,<br/>real buttons"]
  chart -.->|"click"| tx["Transactions page,<br/>filtered (A1.6)"]
  legend -.-> tx
```

- The table and the legend are every chart's keyboard-reachable equivalent.
- ECharts' own accessibility label stays off in favour of ours: in the selection slice it read raw integer cents.
- Money reaches ECharts as integer cents and is formatted from integers, never through a float.
- The build tree-shakes ECharts, so each component a chart uses (title, legend, tooltip) is registered explicitly.
- A new chart type is a new chart model with its table or legend; ECharts already has the [series types](https://echarts.apache.org/en/feature.html) we are likely to want.
