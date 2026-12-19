// ------------------------------
// app.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The root component: measures the area the app has to choose a layout (AD-21), loads machine
 * settings, handles menu commands and the save shortcut, and draws the shell, the save state and
 * the current page.
 */

import { useEffect, useMemo, type ReactElement } from 'react';

import { SAVE_TRIGGER } from '@folio/host-api';

import { applySettings, chooseMonth, navigateTo } from './app-state.js';
import { useAppServices } from './app-services.js';
import { LayoutProvider, useLayout } from './layout-context.js';
import { handleMenuCommand, MENU_ENTRIES, type MenuActions } from './menu-commands.js';
import { formatMonthLabel, recentMonths } from './month-label.js';
import { FOOTER_PAGES, isPageId, NAVIGATION_PAGES, type PageDefinition } from './pages.js';
import { testIds } from './test-ids.js';
import { ClosePrompt, SaveNotice } from './save-and-close.js';
import { SAVE_STATUS_TEXT } from './save-text.js';
import { useAppState } from './use-app-state.js';
import { useOpenBudget } from './use-open-budget.js';
import { saveStatusOf } from '../session/budget-document.js';
import { readMachineSettings, parseYearMonth } from '@folio/core';
import { SetupLauncher } from '../setup/setup-launcher.js';
import { PageRouter } from '../screens/page-router.js';
import { AppRoot, AppShell, type AppNavigationItem } from '../ui/fluent/index.js';

const MONTHS_SHOWN = 12;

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
  const { host, store, cspNonce, documents } = useAppServices();
  const state = useAppState(store);
  const open = useOpenBudget();
  const { resolved, interaction } = useLayout();
  const actions = useMemo<MenuActions>(
    () => ({
      save: () => {
        void documents.requestSave(SAVE_TRIGGER.manual);
      },
    }),
    [documents],
  );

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
        handleMenuCommand(store, command, actions);
      }),
    [host, store, actions],
  );

  useEffect(() => {
    // Ctrl+S, or Cmd+S on macOS, where the native menu may also send Save; a second save of a
    // clean file writes nothing.
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isSaveShortcut(event)) {
        event.preventDefault();
        actions.save();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [actions]);

  const months = recentMonths(state.month, MONTHS_SHOWN).map((month) => ({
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
        notice={<SaveNotice />}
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
          fileName: state.fileName,
          statusText: open === null ? '' : SAVE_STATUS_TEXT[saveStatusOf(open.state)],
          fileNameTestId: testIds.topBar.fileName,
          statusTestId: testIds.topBar.saveStatus,
          menuLabel: 'Menu',
          menuTestId: testIds.topBar.menu,
          menuItems: MENU_ENTRIES.map((entry) => ({
            id: entry.command,
            label: entry.label,
            testId: testIds.topBar.menuItem(entry.command),
            onSelect: () => {
              handleMenuCommand(store, entry.command, actions);
            },
          })),
          commands: [
            // Placeholders: they do nothing until the features behind them are built.
            { id: 'undo', label: 'Undo', icon: 'undo', testId: testIds.topBar.undo, onClick: noop },
            { id: 'redo', label: 'Redo', icon: 'redo', testId: testIds.topBar.redo, onClick: noop },
            {
              id: 'import',
              label: 'Import CSV',
              icon: 'import',
              testId: testIds.topBar.importCsv,
              onClick: noop,
            },
          ],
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
        <ClosePrompt />
      </AppShell>
    </AppRoot>
  );
}

/**
 * @param event - A key press.
 * @returns True for Ctrl+S or Cmd+S with no other modifier.
 */
function isSaveShortcut(event: KeyboardEvent): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === 's'
  );
}

/** Does nothing; stands in for commands whose features are not built. */
function noop(): void {
  // Intentionally empty.
}
