// ------------------------------
// app.test.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { decodeFolio, fixedClock, localDate, type IdSource } from '@folio/core';
import { createMockHost, type HostApi, type MockHost } from '@folio/host-api';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './app.js';
import { AppServicesProvider } from './app-services.js';
import { createAppStore, type AppStore } from './app-state.js';
import { createDocumentController } from '../session/document-controller.js';
import { createHostSession } from '../session/host-session.js';
import { webDigest } from '../session/web-digest.js';
import { SETUP_FLOW_KIND } from '../setup/setup-flow.js';
import { FILE_STATUS_TEXT } from './file-status.js';
import { isMenuCommandAvailable, MENU_ENTRIES } from './menu-commands.js';

/**
 * @returns A source of distinct ids.
 */
function sequentialIds(): IdSource {
  let next = 0;
  return () => {
    next += 1;
    return `aaaaaaaa-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}

interface Rendered {
  readonly host: MockHost;
  readonly store: AppStore;
}

/**
 * Make the layout's measured area the given width; jsdom lays nothing out, so every element is 0
 * wide unless a test says otherwise.
 * @param width - The width, in CSS pixels, of the area the app has.
 */
function setAreaWidth(width: number): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width,
    height: 800,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: 800,
    toJSON: () => ({}),
  });
}

/**
 * Render the whole app against a mock host and wait until the settings have been read.
 * @param settings - The machine settings the mock host starts with.
 * @param width - The width of the area the app has; a regular desktop window when omitted.
 * @param failWrites - Whether every file write is refused, as a full disk would.
 * @returns The host and the store, for assertions.
 */
async function renderApp(
  settings: unknown = null,
  width = 1440,
  failWrites = false,
): Promise<Rendered> {
  setAreaWidth(width);
  const host = createMockHost({ settings });
  const services: HostApi = failWrites
    ? { ...host, writeFileAtomic: () => Promise.reject(new Error('disk full')) }
    : host;
  const store = createAppStore(fixedClock(localDate('2026-11-13')));
  render(
    <AppServicesProvider
      services={{
        host: services,
        store,
        cspNonce: undefined,
        formFactor: 'desktop',
        input: { pointer: 'fine', hover: true },
        clock: fixedClock(localDate('2026-11-13')),
        ids: sequentialIds(),
        documents: createDocumentController(createHostSession(services)),
      }}
    >
      <App />
    </AppServicesProvider>,
  );
  await waitFor(() => {
    expect(store.getState().ready).toBe(true);
  });
  return { host, store };
}

beforeEach(() => {
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('App', () => {
  describe('defaultState', () => {
    it('showsTheOverviewPageWithTheShellControls', async () => {
      await renderApp();
      expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeDefined();
      for (const name of ['Menu', 'Undo', 'Redo', 'Import CSV', 'Month']) {
        expect(screen.getByRole(name === 'Month' ? 'combobox' : 'button', { name })).toBeDefined();
      }
      expect(screen.getByTestId('topbar-file-name').textContent).toBe(FILE_STATUS_TEXT.noFile);
      expect(screen.queryByTestId('topbar-save-status')).toBeNull();
    });
  });

  describe('commandsWhoseFeatureIsNotBuilt', () => {
    it('showTheirButtonsAndMenuEntriesDisabled', async () => {
      await renderApp();
      for (const [testId, command] of [
        ['topbar-undo', 'undo'],
        ['topbar-redo', 'redo'],
        ['topbar-import-csv', 'importCsv'],
      ] as const) {
        expect(screen.getByTestId<HTMLButtonElement>(testId).disabled).toBe(
          !isMenuCommandAvailable(command),
        );
      }
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
      const entries = await screen.findAllByRole('menuitem');
      expect(entries.map((entry) => entry.getAttribute('aria-disabled') === 'true')).toEqual(
        MENU_ENTRIES.map((entry) => !isMenuCommandAvailable(entry.command)),
      );
    });
  });

  describe('clickingANavigationItem', () => {
    it('showsThatPage', async () => {
      const { store } = await renderApp();
      fireEvent.click(screen.getByTestId('nav-transactions'));
      expect(store.getState().page).toBe('transactions');
      expect(await screen.findByRole('heading', { level: 1, name: 'Transactions' })).toBeDefined();
    });
  });

  describe('everyNavigationItem', () => {
    it('hasAStableTestIdAndAName', async () => {
      await renderApp();
      for (const [id, name] of [
        ['overview', 'Overview'],
        ['transactions', 'Transactions'],
        ['reporting', 'Reporting'],
        ['net-worth', 'Net worth'],
        ['accounts', 'Accounts'],
        ['rules', 'Rules & categories'],
        ['settings', 'Settings'],
      ] as const) {
        expect(screen.getByTestId(`nav-${id}`).textContent).toBe(name);
      }
    });
  });

  describe('storedDarkTheme', () => {
    it('appliesItToTheRootElement', async () => {
      await renderApp({ theme: 'dark' });
      await waitFor(() => {
        expect(document.documentElement.dataset['theme']).toBe('dark');
      });
    });
  });

  describe('aPastMonthChosenInThePicker', () => {
    it('stillOffersTheLaterMonthsUpToTheCurrentOne', async () => {
      const { store } = await renderApp();
      fireEvent.click(screen.getByRole('combobox', { name: 'Month' }));
      fireEvent.click(await screen.findByRole('option', { name: 'August 2026' }));
      await waitFor(() => {
        expect(store.getState().month).toBe('2026-08');
      });
      fireEvent.click(screen.getByRole('combobox', { name: 'Month' }));
      fireEvent.click(await screen.findByRole('option', { name: 'November 2026' }));
      await waitFor(() => {
        expect(store.getState().month).toBe('2026-11');
      });
    });
  });

  describe('aMenuCommandFromTheHost', () => {
    it('showsTheSettingsPageForSettings', async () => {
      const { host, store } = await renderApp();
      host.controls.emitMenuCommand('settings');
      await waitFor(() => {
        expect(store.getState().page).toBe('settings');
      });
    });
  });
});

describe('App', () => {
  describe('theNewCommand', () => {
    it('makesTheFileFromTheDialogAndShowsItsName', async () => {
      const { host, store } = await renderApp();
      host.controls.queueSaveDialog({ path: '/data/Fresh.folio', name: 'Fresh.folio' });
      host.controls.emitMenuCommand('new');
      expect(await screen.findByTestId('dialog-setup')).toBeDefined();
      fireEvent.click(screen.getByTestId('dialog-setup-close'));
      await waitFor(() => {
        expect(store.getState().fileName).toBe('Fresh.folio');
      });
      expect(store.getState().setup.kind).toBe(SETUP_FLOW_KIND.closed);
      expect(host.controls.fileBytes('/data/Fresh.folio')).toBeDefined();
    });

    it('showsTheNewFileAsSavedUntilItChanges', async () => {
      const { host } = await renderApp();
      host.controls.queueSaveDialog({ path: '/data/Fresh.folio', name: 'Fresh.folio' });
      host.controls.emitMenuCommand('new');
      fireEvent.click(await screen.findByTestId('dialog-setup-next'));
      fireEvent.change(screen.getByTestId('setup-account-name'), { target: { value: 'Everyday' } });
      fireEvent.click(screen.getByTestId('setup-account-add'));
      fireEvent.click(screen.getByTestId('dialog-setup-close'));
      expect((await screen.findByTestId('topbar-save-status')).textContent).toBe(
        FILE_STATUS_TEXT.saved,
      );
      fireEvent.click(screen.getByTestId('nav-accounts'));
      fireEvent.click(await screen.findByRole('button', { name: 'Open Everyday' }));
      fireEvent.click(within(screen.getByTestId('account-manage-toggle')).getByRole('button'));
      fireEvent.click(await screen.findByTestId('account-action-archive'));
      expect(screen.getByTestId('topbar-save-status').textContent).toBe(FILE_STATUS_TEXT.unsaved);
    });

    it('closesTheDialogWithoutAFileWhenTheLocationIsCancelledAfterClose', async () => {
      const { host, store } = await renderApp();
      host.controls.emitMenuCommand('new');
      fireEvent.click(await screen.findByTestId('dialog-setup-close'));
      await waitFor(() => {
        expect(store.getState().setup.kind).toBe(SETUP_FLOW_KIND.closed);
      });
      expect(host.controls.fileBytes('/data/Fresh.folio')).toBeUndefined();
      expect(store.getState().fileName).toBeNull();
    });

    it('keepsTheDialogOpenWhenTheLocationIsCancelledAfterFinish', async () => {
      const { host, store } = await renderApp();
      host.controls.emitMenuCommand('new');
      for (let step = 0; step < 3; step += 1) {
        fireEvent.click(await screen.findByTestId('dialog-setup-next'));
        if (step === 0) {
          fireEvent.change(screen.getByTestId('setup-account-name'), {
            target: { value: 'Everyday' },
          });
          fireEvent.click(screen.getByTestId('setup-account-add'));
        }
      }
      fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));
      await waitFor(() => {
        expect(screen.getByTestId<HTMLButtonElement>('dialog-setup-next').disabled).toBe(false);
      });
      expect(store.getState().setup.kind).not.toBe(SETUP_FLOW_KIND.closed);
    });

    it('keepsTheAccountsEnteredBeforeTheDialogWasClosedAfterStepTwo', async () => {
      const { host, store } = await renderApp();
      host.controls.queueSaveDialog({ path: '/data/Fresh.folio', name: 'Fresh.folio' });
      host.controls.emitMenuCommand('new');
      fireEvent.click(await screen.findByTestId('dialog-setup-next'));
      fireEvent.change(screen.getByTestId('setup-account-name'), { target: { value: 'Everyday' } });
      fireEvent.click(screen.getByTestId('setup-account-add'));
      fireEvent.click(screen.getByTestId('dialog-setup-next'));
      fireEvent.click(screen.getByTestId('dialog-setup-close'));
      await waitFor(() => {
        expect(store.getState().fileName).toBe('Fresh.folio');
      });
      const decoded = await decodeFolio(
        host.controls.fileBytes('/data/Fresh.folio') ?? new Uint8Array(),
        {
          digest: webDigest,
        },
      );
      expect(decoded.ok && decoded.value.model.accounts.map((account) => account.name)).toEqual([
        'Everyday',
      ]);
      expect(decoded.ok && decoded.value.model.settings.setup.completedSteps).toEqual(['accounts']);
    });

    it('makesAFileWithoutHouseholdWhenOnlyNetWorthIsOn', async () => {
      const { host, store } = await renderApp();
      host.controls.queueSaveDialog({ path: '/data/Fresh.folio', name: 'Fresh.folio' });
      host.controls.emitMenuCommand('new');
      fireEvent.click(await screen.findByTestId('setup-module-household'));
      fireEvent.click(screen.getByTestId('dialog-setup-close'));
      await waitFor(() => {
        expect(store.getState().fileName).toBe('Fresh.folio');
      });
      const decoded = await decodeFolio(
        host.controls.fileBytes('/data/Fresh.folio') ?? new Uint8Array(),
        {
          digest: webDigest,
        },
      );
      expect(decoded.ok && decoded.value.model.settings.enabledModules).toEqual(['networth']);
    });

    it('tellsThePersonWhenTheFileCannotBeWrittenAndStaysOpen', async () => {
      const { host, store } = await renderApp(null, 1440, true);
      host.controls.queueSaveDialog({ path: '/data/Fresh.folio', name: 'Fresh.folio' });
      host.controls.emitMenuCommand('new');
      fireEvent.click(await screen.findByTestId('dialog-setup-close'));
      expect((await screen.findByRole('alert')).textContent).toContain('could not be created');
      expect(store.getState().setup.kind).not.toBe(SETUP_FLOW_KIND.closed);
    });
  });
});

describe('App', () => {
  describe('aRegularWidth', () => {
    it('showsTheLeftPaneAndTheMenuAndCommandsInTheTopBar', async () => {
      await renderApp(null, 1440);
      expect(screen.getByTestId('app-shell').dataset['navigation']).toBe('leftPane');
      expect(screen.queryByTestId('topbar-navigation')).toBeNull();
      expect(screen.getByTestId('topbar-undo')).toBeDefined();
    });
  });

  describe('aCompactWidth', () => {
    it('showsTheDrawerToggleAndMovesTheCommandsToTheMenu', async () => {
      await renderApp(null, 480);
      expect(screen.getByTestId('app-shell').dataset['navigation']).toBe('drawer');
      expect(screen.getByRole('button', { name: 'Navigation' })).toBeDefined();
      expect(screen.queryByTestId('topbar-undo')).toBeNull();
      expect(screen.queryByTestId('nav-overview')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
      expect(await screen.findByRole('menuitem', { name: 'Import CSV' })).toBeDefined();
    });

    it('opensTheDrawerAndClosesItAfterAPageIsChosen', async () => {
      const { store } = await renderApp(null, 480);
      fireEvent.click(screen.getByRole('button', { name: 'Navigation' }));
      fireEvent.click(await screen.findByTestId('nav-accounts'));
      expect(store.getState().page).toBe('accounts');
      await waitFor(() => {
        expect(screen.queryByTestId('nav-accounts')).toBeNull();
      });
      expect(screen.getByRole('button', { name: 'Navigation' }).getAttribute('aria-expanded')).toBe(
        'false',
      );
    });
  });

  describe('theLayoutRoot', () => {
    it('reportsTheProfileTheWidthClassAndWhereTheLayoutCameFrom', async () => {
      await renderApp(null, 1700);
      const root = screen.getByTestId('layout-root');
      expect(root.dataset['formFactor']).toBe('desktop');
      expect(root.dataset['widthClass']).toBe('wide');
      expect(root.dataset['layoutSource']).toBe('desktop/wide');
      expect(root.dataset['targetSize']).toBe('standard');
    });
  });
});

describe('SettingsPage', () => {
  describe('choosingTheDarkTheme', () => {
    it('appliesItAndSavesItThroughTheHost', async () => {
      const { host, store } = await renderApp();
      fireEvent.click(screen.getByTestId('nav-settings'));
      fireEvent.click(await screen.findByRole('radio', { name: 'Dark' }));
      await waitFor(() => {
        expect(store.getState().themePreference).toBe('dark');
        expect(host.controls.settings).toEqual({ theme: 'dark' });
      });
    });
  });

  describe('resetWithConfirmation', () => {
    it('opensADialogThatConfirmingResetsTheTheme', async () => {
      const { store } = await renderApp({ theme: 'dark' });
      fireEvent.click(screen.getByTestId('nav-settings'));
      fireEvent.click(await screen.findByTestId('settings-reset'));
      const dialog = await screen.findByRole('dialog', { name: 'Reset settings?' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Reset' }));
      await waitFor(() => {
        expect(store.getState().themePreference).toBe('system');
        expect(screen.queryByRole('dialog')).toBeNull();
      });
    });
  });

  describe('resetThenCancel', () => {
    it('closesTheDialogAndKeepsTheTheme', async () => {
      const { store } = await renderApp({ theme: 'dark' });
      fireEvent.click(screen.getByTestId('nav-settings'));
      fireEvent.click(await screen.findByTestId('settings-reset'));
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(store.getState().themePreference).toBe('dark');
    });
  });

  describe('accountsPage', () => {
    it('saysHowToMakeABudgetWhenNoneIsOpen', async () => {
      await renderApp();
      fireEvent.click(await screen.findByTestId('nav-accounts'));
      expect(screen.getByText(/No budget is open/u)).toBeDefined();
    });

    it('listsTheAccountsOfABudgetMadeWhileTheAppRuns', async () => {
      const { host, store } = await renderApp();
      fireEvent.click(await screen.findByTestId('nav-accounts'));
      host.controls.queueSaveDialog({ path: '/data/Fresh.folio', name: 'Fresh.folio' });
      host.controls.emitMenuCommand('new');
      fireEvent.click(await screen.findByTestId('dialog-setup-next'));
      fireEvent.change(screen.getByTestId('setup-account-name'), { target: { value: 'Everyday' } });
      fireEvent.click(screen.getByTestId('setup-account-add'));
      fireEvent.click(screen.getByTestId('dialog-setup-close'));
      await waitFor(() => {
        expect(store.getState().fileName).toBe('Fresh.folio');
      });
      expect(await screen.findByRole('button', { name: 'Open Everyday' })).toBeDefined();
    });
  });
});
