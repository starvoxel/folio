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
import { fileStatus } from './file-status.js';
import { useAppServices } from './app-services.js';
import { LayoutProvider, useLayout } from './layout-context.js';
import { useActiveModules } from '../module-host/active-modules.js';
import type { ModuleMenuCommand, UiRegistry } from '../module-host/ui-module-host.js';
import { OpenBudgetModules } from './open-budget-modules.js';
import {
  FIRST_MENU_ENTRIES,
  handleMenuCommand,
  isMenuCommandAvailable,
  LAST_MENU_ENTRIES,
  type MenuActions,
  type MenuEntry,
} from './menu-commands.js';
import { formatMonthLabel, recentMonths } from './month-label.js';
import { isFooterPage, isPageId, shownPages, type PageDefinition } from './pages.js';
import { testIds } from './test-ids.js';
import { ClosePrompt, SaveNotice } from './save-and-close.js';
import { useAppState } from './use-app-state.js';
import { useCurrentPage } from './use-current-page.js';
import { useOpenBudget } from './use-open-budget.js';
import { saveStatusOf } from '../session/budget-document.js';
import { currentMonth, readMachineSettings, parseYearMonth } from '@folio/core';
import { SetupLauncher } from '../setup/setup-launcher.js';
import { PageRouter } from '../screens/page-router.js';
import type { MenuCommand } from '@folio/host-api';
import {
  AppRoot,
  AppShell,
  type AppIconName,
  type AppNavigationItem,
  type TopBarMenuItem,
} from '../ui/fluent/index.js';

const MONTHS_SHOWN = 12;

/**
 * The app's own command bar buttons (H1.5), before the modules'. Each is the same command as its
 * menu entry.
 */
const TOP_BAR_COMMANDS = [
  { id: 'undo', command: 'undo', label: 'Undo', icon: 'undo' },
  { id: 'redo', command: 'redo', label: 'Redo', icon: 'redo' },
] as const satisfies readonly {
  readonly id: 'undo' | 'redo';
  readonly command: MenuCommand;
  readonly label: string;
  readonly icon: AppIconName;
}[];

/**
 * The whole app: measures the area it has so a layout can be chosen for it (AD-21), then draws the
 * app inside that.
 * @param props - What the modules add.
 * @param props.modules - The user interface of every module the app has.
 * @returns The app element.
 */
export function App(props: { readonly modules: UiRegistry }): ReactElement {
  return (
    <LayoutProvider>
      <OpenBudgetModules registry={props.modules}>
        <AppView />
      </OpenBudgetModules>
    </LayoutProvider>
  );
}

/**
 * The app inside its measured area: loads the machine settings, listens for menu commands from
 * the host, and draws the shell, which the layout arranges, with the current page.
 * @returns The app view element.
 */
function AppView(): ReactElement {
  const { host, store, cspNonce, clock, documents } = useAppServices();
  const state = useAppState(store);
  const open = useOpenBudget();
  const { dialogs, pages, menuCommands } = useActiveModules();
  // Without a budget nothing is switched on, so the modules have no page or command to show.
  const shown = shownPages(open === null ? [] : pages);
  const moduleCommands = open === null ? [] : menuCommands;
  const current = useCurrentPage(shown);
  const { resolved, interaction } = useLayout();
  const actions = useMemo<MenuActions>(
    () => ({
      save: () => {
        void documents.requestSave(SAVE_TRIGGER.manual);
      },
    }),
    [documents],
  );
  const status = fileStatus(state.fileName, open === null ? null : saveStatusOf(open.state));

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
  const toMenuItem = (entry: MenuEntry): TopBarMenuItem => ({
    id: entry.command,
    label: entry.label,
    testId: testIds.topBar.menuItem(entry.command),
    disabled: !isMenuCommandAvailable(entry.command),
    onSelect: () => {
      handleMenuCommand(store, entry.command, actions);
    },
  });
  const toModuleMenuItem = ({ id, label, run }: ModuleMenuCommand): TopBarMenuItem => ({
    id,
    label,
    testId: testIds.topBar.menuItem(id),
    disabled: false,
    onSelect: () => {
      store.setState(run);
    },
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
          items: shown.filter((page) => !isFooterPage(page)).map(toItem),
          footerItems: shown.filter(isFooterPage).map(toItem),
          selected: current.page.id,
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
          menuItems: [
            ...FIRST_MENU_ENTRIES.map(toMenuItem),
            ...moduleCommands.map(toModuleMenuItem),
            ...LAST_MENU_ENTRIES.map(toMenuItem),
          ],
          commands: [
            ...TOP_BAR_COMMANDS.map((command) => ({
              id: command.id,
              label: command.label,
              icon: command.icon,
              testId: testIds.topBar[command.id],
              disabled: !isMenuCommandAvailable(command.command),
              onClick: () => {
                handleMenuCommand(store, command.command, actions);
              },
            })),
            ...moduleCommands.map(({ id, label, icon, testId, run }) => ({
              id,
              label,
              icon,
              testId,
              disabled: false,
              onClick: () => {
                store.setState(run);
              },
            })),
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
        <PageRouter {...current} />
        <SetupLauncher />
        {dialogs.map((dialog) => (
          <dialog.component key={dialog.key} />
        ))}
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
