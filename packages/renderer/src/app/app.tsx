// ------------------------------
// app.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The root component: measures the area the app has to choose a layout (AD-21), loads machine
 * settings, handles menu commands and draws the shell and the current page.
 */

import { useEffect, type ReactElement } from 'react';

import { applySettings, chooseMonth, navigateTo } from './app-state.js';
import { fileStatus } from './file-status.js';
import { useAppServices } from './app-services.js';
import { LayoutProvider, useLayout } from './layout-context.js';
import { handleMenuCommand, isMenuCommandAvailable, MENU_ENTRIES } from './menu-commands.js';
import { formatMonthLabel, recentMonths } from './month-label.js';
import { FOOTER_PAGES, isPageId, NAVIGATION_PAGES, type PageDefinition } from './pages.js';
import { testIds } from './test-ids.js';
import { useAppState } from './use-app-state.js';
import { useOpenBudget } from './use-open-budget.js';
import { currentMonth, readMachineSettings, parseYearMonth } from '@folio/core';
import { SetupLauncher } from '../setup/setup-launcher.js';
import { PageRouter } from '../screens/page-router.js';
import type { MenuCommand } from '@folio/host-api';
import { AppRoot, AppShell, type AppIconName, type AppNavigationItem } from '../ui/fluent/index.js';

const MONTHS_SHOWN = 12;

/** The command bar's buttons (H1.5), each the same command as its menu entry. */
const TOP_BAR_COMMANDS = [
  { id: 'undo', command: 'undo', label: 'Undo', icon: 'undo' },
  { id: 'redo', command: 'redo', label: 'Redo', icon: 'redo' },
  { id: 'importCsv', command: 'importCsv', label: 'Import CSV', icon: 'import' },
] as const satisfies readonly {
  readonly id: 'undo' | 'redo' | 'importCsv';
  readonly command: MenuCommand;
  readonly label: string;
  readonly icon: AppIconName;
}[];

/**
 * The whole app: measures the area it has so a layout can be chosen for it (AD-21), then draws the
 * app inside that.
 * @returns The app element.
 */
export function App(): ReactElement {
  return (
    <LayoutProvider>
      <AppView />
    </LayoutProvider>
  );
}

/**
 * The app inside its measured area: loads the machine settings, listens for menu commands from
 * the host, and draws the shell, which the layout arranges, with the current page.
 * @returns The app view element.
 */
function AppView(): ReactElement {
  const { host, store, cspNonce, clock } = useAppServices();
  const state = useAppState(store);
  const { resolved, interaction } = useLayout();
  const budget = useOpenBudget();
  const status = fileStatus(state.fileName, budget?.state.dirty ?? false);

  useEffect(() => {
    let active = true;
    const load = async (): Promise<void> => {
      let raw: unknown = null;
      try {
        raw = await host.readSettings();
      } catch {
        // Unreadable settings are the same as none: start with the defaults.
      }
      if (active) {
        store.setState((current) => applySettings(current, readMachineSettings(raw)));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [host, store]);

  useEffect(
    () =>
      host.onMenuCommand((command) => {
        handleMenuCommand(store, command);
      }),
    [host, store],
  );

  // The list ends at this month, not the chosen one, so a past choice can still move forward.
  const months = recentMonths(currentMonth(clock), MONTHS_SHOWN).map((month) => ({
    value: month,
    label: formatMonthLabel(month),
  }));
  const toItem = (page: PageDefinition): AppNavigationItem => ({
    value: page.id,
    label: page.title,
    icon: page.icon,
    testId: testIds.nav(page.id),
  });

  return (
    <AppRoot themePreference={state.themePreference} cspNonce={cspNonce}>
      <AppShell
        layout={resolved.definition}
        interaction={interaction}
        drawerToggleLabel="Navigation"
        drawerToggleTestId={testIds.topBar.navigation}
        navigation={{
          title: 'Folio',
          label: 'Main navigation',
          items: NAVIGATION_PAGES.map(toItem),
          footerItems: FOOTER_PAGES.map(toItem),
          selected: state.page,
          onSelect: (value) => {
            if (isPageId(value)) {
              store.setState((current) => navigateTo(current, value));
            }
          },
        }}
        topBar={{
          fileName: status.title,
          statusText: status.status,
          fileNameTestId: testIds.topBar.fileName,
          statusTestId: testIds.topBar.saveStatus,
          menuLabel: 'Menu',
          menuTestId: testIds.topBar.menu,
          menuItems: MENU_ENTRIES.map((entry) => ({
            id: entry.command,
            label: entry.label,
            testId: testIds.topBar.menuItem(entry.command),
            disabled: !isMenuCommandAvailable(entry.command),
            onSelect: () => {
              handleMenuCommand(store, entry.command);
            },
          })),
          commands: TOP_BAR_COMMANDS.map((command) => ({
            id: command.id,
            label: command.label,
            icon: command.icon,
            testId: testIds.topBar[command.id],
            disabled: !isMenuCommandAvailable(command.command),
            onClick: () => {
              handleMenuCommand(store, command.command);
            },
          })),
          monthLabel: 'Month',
          monthTestId: testIds.topBar.month,
          months,
          selectedMonth: state.month,
          onMonthChange: (value) => {
            const parsed = parseYearMonth(value);
            if (parsed.ok) {
              store.setState((current) => chooseMonth(current, parsed.value));
            }
          },
        }}
      >
        <PageRouter page={state.page} />
        <SetupLauncher />
      </AppShell>
    </AppRoot>
  );
}
