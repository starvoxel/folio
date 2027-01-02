---
section: '09.08'
title: 'Package layout, UI and layouts'
lifecycle: published
tags: [decisions, ui, layout]
key_files:
  - .dependency-cruiser.cjs
  - packages/renderer/src/layout/resolve-layout.ts
---

> Decisions AD-13, AD-14, AD-15, AD-21. The list of all decisions is in [09_architecture_decisions.md](09_architecture_decisions.md).

## AD-13. Charts are ECharts behind chart models

_Status._ Not built; it comes with [Reporting](../../plans/reporting.md), milestone 2.

_Decision._ The four chart types (donut, stacked bar, column bars, diverging bars) are drawn with ECharts (Apache-2.0, SVG renderer). A chart model holds everything a chart shows, so the renderer can be replaced without touching it. The model and how a chart is built from it are in [08.06 UI and layouts](08_06_ui_layouts.md#charts).

_Alternatives kept in reserve_ (all MIT or ISC): Recharts, visx, Chart.js, Observable Plot. ECharts releases slowly (one release in six months when it was chosen), which the chart-model boundary makes tolerable.

## AD-14. Package layout, UI state and testing

_Decision._ The repository is a workspace of packages ([04_solution_strategy.md](04_solution_strategy.md#solution-structure) shows them and which may import which). Layers inside `core` (`domain`, `commands`, `file` and so on) are folders, not extra packages. The domain model is laid out by module: `core/src/shared/` is always on, and each module has `core/src/modules/<name>/` ([08.03 Module rules](08_03_module_rules.md)).

UI state is a store that components read, with logic kept out of components ([08.06 UI and layouts](08_06_ui_layouts.md#ui-state)). Tests come in four kinds, and unit tests sit next to the code they test ([08.07 Testing](08_07_testing.md)).

_Unit tests sit next to the code they test_, so they are easy to find, move or go with their module, and keep imports short. The cost is a rule that keeps test files out of builds. The other kinds span packages or need a real environment, so they live under `tests/<kind>/`. _Rejected:_ a mirrored `tests/unit/` tree, which works as well but has longer paths and two trees that can drift apart.

_Consequences._ One language covers domain, UI, host and tests, so the same core runs in the desktop app, a Node test and a browser.

## AD-15. The design system is Fluent UI React v9 behind app components

_Context._ Fluent UI React v9 matches the prototype's look, is maintained by Microsoft (908 commits by 65 authors in the 12 months to November 2026) and has the components the design needs. A design system still changes faster than a domain, and replaceable presentation is a quality goal.

_Decision._ Use `@fluentui/react-components` v9 with its light and dark themes and a brand ramp around the prototype's accent (#0078D4), and contain it. TanStack Virtual (MIT, founder-led) draws the rows of tables that can hold thousands:

1. Fluent is imported only under `renderer/src/ui/fluent/`, behind app components.
2. Colours, spacing and type come only from Fluent tokens, never hard-coded.
3. One theme module sets the themes and follows the system theme unless the person chose light or dark (H1.9).

The traps, component mapping, buttons and tables are in [08.06 UI and layouts](08_06_ui_layouts.md#the-design-system).

_Revisit when_ a design review prefers another system, or Fluent UI's maintenance changes. The change stays inside `renderer/src/ui/fluent/`.

## AD-21. Layouts are chosen by form-factor profile and width class

_Context._ The app must look right at any window width and shape, ultrawide included, and other form factors may want layouts of their own. A layout tied to one aspect ratio, or to breakpoints scattered through screens, would have to be rewritten for each.

_Decision._ Two independent inputs choose the layout, and screens know neither.

How the two are turned into a layout is in [08.06 UI and layouts](08_06_ui_layouts.md#layouts).

How it works is in [08.06 UI and layouts](08_06_ui_layouts.md).

_Alternatives rejected._ Detecting the profile from the window width fails for a phone in landscape or a desktop window made narrow. Breakpoints inside screens spread layout across every page. CSS media queries alone cannot change the navigation form or the top bar's content.

_Consequences._ On ultrawide screens the column stays centred with empty space beside it. A host whose input can change while running needs a change subscription. The integration tests cover every profile at every width class; a profile that gets its own layouts needs its own table there.
