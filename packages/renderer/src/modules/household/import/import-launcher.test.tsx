// ------------------------------
// import-launcher.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { fixedClock, localDate, STAGING_FAILURE_MESSAGES, HOUSEHOLD_MODULE } from '@folio/core';
import { createMockHost, type FileRef, type MockHost } from '@folio/host-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import malformedCsv from '#tests/fixtures/csv/malformed-date.csv?raw';
import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import {
  asciiBytes,
  countingIds,
  IMPORT_ACCOUNT,
  IMPORT_ACCOUNT_COMMANDS,
} from '#tests/support/import-budget.js';
import { AppServicesProvider } from '../../../app/app-services.js';
import { createAppStore, openImport, showOpenFile, type AppStore } from '../../../app/app-state.js';
import { formatDayLabel } from '../../../app/month-label.js';
import { testIds } from '../../../app/test-ids.js';
import {
  createDocumentController,
  type DocumentController,
} from '../../../session/document-controller.js';
import { createHostSession } from '../../../session/host-session.js';
import { AppRoot } from '../../../ui/fluent/index.js';
import { ImportLauncher } from './import-launcher.js';
import { IMPORT_TEXT, ROW_MARK_TEXT } from './import-messages.js';

const ids = testIds.importCsv;
const BANK_FILE: FileRef = { path: '/data/eq-bank.csv', name: 'eq-bank.csv' };
const BUDGET_FILE: FileRef = { path: '/data/Household.folio', name: 'Household.folio' };
const clock = fixedClock(localDate('2026-12-24'));
const ROW_COUNT = eqBankCsv.trim().split('\n').length - 1;
const NEXT = `${ids.dialog}-next`;

interface Opened {
  readonly host: MockHost;
  readonly store: AppStore;
  readonly documents: DocumentController;
}

/**
 * Show the import dialog over a budget with the three accounts of the import budget.
 * @returns The host, the app state and the open budget.
 */
async function openDialog(): Promise<Opened> {
  const host = createMockHost();
  const store = createAppStore(clock);
  const documents = createDocumentController(createHostSession(host));
  host.controls.queueSaveDialog(BUDGET_FILE);
  const made = await documents.createBudget(
    'Household 2027',
    [HOUSEHOLD_MODULE],
    IMPORT_ACCOUNT_COMMANDS,
  );
  expect(made.ok).toBe(true);
  store.setState((state) => openImport(showOpenFile(state, BUDGET_FILE.name)));
  render(
    <AppServicesProvider
      services={{
        host,
        store,
        cspNonce: undefined,
        formFactor: 'desktop',
        input: { pointer: 'fine', hover: true },
        clock,
        ids: countingIds(),
        documents,
      }}
    >
      <AppRoot themePreference="light" cspNonce={undefined}>
        <ImportLauncher />
      </AppRoot>
    </AppServicesProvider>,
  );
  return { host, store, documents };
}

/**
 * Choose a file in the dialog's first step, and wait until it has been read.
 * @param opened - The open dialog.
 * @param text - The file's text.
 */
async function chooseFile(opened: Opened, text: string): Promise<void> {
  opened.host.controls.putFile(BANK_FILE.path, asciiBytes(text));
  opened.host.controls.queueOpenDialog(BANK_FILE);
  fireEvent.click(screen.getByTestId(ids.chooseFile));
  await waitFor(() => {
    expect(screen.queryByTestId(ids.file) ?? screen.queryByTestId(ids.fileProblem)).not.toBeNull();
  });
}

/**
 * Pick an account in the preview.
 * @param name - The account's name.
 */
function chooseAccount(name: string): void {
  fireEvent.click(screen.getByTestId(ids.account));
  fireEvent.click(screen.getByRole('option', { name }));
}

/** @returns The dialog's Import button. */
function importButton(): HTMLButtonElement {
  return screen.getByTestId<HTMLButtonElement>(NEXT);
}

beforeEach(() => {
  // jsdom lays nothing out; without heights the table would have no rows in view.
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(34);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ImportLauncher', () => {
  describe('everyStepBeforeImport', () => {
    it('leavesTheBudgetUnchanged', async () => {
      const opened = await openDialog();
      const model = opened.documents.current?.store.getState().model;
      const unchanged = (): void => {
        expect(opened.documents.current?.store.getState().model).toBe(model);
      };
      await chooseFile(opened, eqBankCsv);
      unchanged();
      chooseAccount(IMPORT_ACCOUNT.other.name);
      unchanged();
      chooseAccount(IMPORT_ACCOUNT.matching.name);
      unchanged();
      fireEvent.click(screen.getByTestId(`${ids.dialog}-back`));
      unchanged();
      await chooseFile(opened, eqBankCsv);
      fireEvent.click(screen.getByTestId(`${ids.dialog}-close`));
      unchanged();
      expect(opened.store.getState().importOpen).toBe(false);
      expect(screen.queryByTestId(ids.dialog)).toBeNull();
    });
  });

  describe('aFileFromAnAccountsProvider', () => {
    it('suggestsThatAccountAndListsEveryRow', async () => {
      await chooseFile(await openDialog(), eqBankCsv);
      expect(screen.getByTestId(ids.account).textContent).toContain(IMPORT_ACCOUNT.matching.name);
      const table = within(screen.getByTestId(ids.rows)).getByRole('table');
      expect(table.getAttribute('aria-rowcount')).toBe(String(ROW_COUNT + 1));
      expect(screen.getAllByText(ROW_MARK_TEXT.toAdd).length).toBeGreaterThan(0);
    });
  });

  describe('importing', () => {
    it('addsTheRowsAndSaysHowMany', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(ROW_COUNT));
      const model = opened.documents.current?.store.getState().model;
      expect(model?.transactions).toHaveLength(ROW_COUNT);
      fireEvent.click(screen.getByTestId(NEXT));
      expect(opened.store.getState().importOpen).toBe(false);
    });
  });

  describe('theSameFileAgain', () => {
    it('skipsEveryRowUntilOneIsKept', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      fireEvent.click(importButton());
      act(() => {
        opened.store.setState((state) => ({ ...state, importOpen: false }));
      });
      act(() => {
        opened.store.setState(openImport);
      });
      await chooseFile(opened, eqBankCsv);
      expect(importButton().disabled).toBe(true);
      expect(screen.getByText(IMPORT_TEXT.nothingToAdd)).toBeDefined();
      const [box] = within(screen.getByTestId(ids.rows)).getAllByRole('checkbox');
      expect(box?.getAttribute('aria-label')).toContain(formatDayLabel(localDate('2026-12-23')));
      const model = opened.documents.current?.store.getState().model;
      fireEvent.click(box ?? document.body);
      expect(screen.getByText(ROW_MARK_TEXT.duplicateKept)).toBeDefined();
      expect(opened.documents.current?.store.getState().model).toBe(model);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(1));
    });
  });

  describe('anAccountOfAnotherProvider', () => {
    it('blocksTheImportUnderTheAccountField', async () => {
      await chooseFile(await openDialog(), eqBankCsv);
      chooseAccount(IMPORT_ACCOUNT.other.name);
      expect(screen.getByText(STAGING_FAILURE_MESSAGES.providerMismatch)).toBeDefined();
      expect(screen.queryByTestId(ids.rows)).toBeNull();
      expect(importButton().disabled).toBe(true);
    });
  });

  describe('anAccountWithNoProvider', () => {
    it('saysItWillTakeTheFilesProviderAndDoes', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      const provider = screen.getByTestId(ids.provider).textContent;
      chooseAccount(IMPORT_ACCOUNT.unset.name);
      expect(screen.getByText(IMPORT_TEXT.takesProvider(provider))).toBeDefined();
      fireEvent.click(importButton());
      const settings = opened.documents.current?.store
        .getState()
        .model.householdAccounts.find((account) => account.id === IMPORT_ACCOUNT.unset.id);
      expect(settings?.provider).toBe('eq-bank');
    });
  });

  describe('aFileThatCannotBeRead', () => {
    it('namesTheRowAndQuotesNothingFromIt', async () => {
      await chooseFile(await openDialog(), malformedCsv);
      const text = screen.getByTestId(ids.fileProblem).textContent;
      expect(text).toContain('Row 4');
      expect(text).not.toContain('2026/12-15');
      expect(importButton().disabled).toBe(true);
    });
  });

  describe('cancellingTheFileDialog', () => {
    it('staysOnTheFirstStep', async () => {
      const opened = await openDialog();
      opened.host.controls.queueOpenDialog(null);
      fireEvent.click(screen.getByTestId(ids.chooseFile));
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId<HTMLButtonElement>(ids.chooseFile).disabled).toBe(false);
    });
  });

  describe('everyControlOfThePreview', () => {
    it('hasAnAccessibleName', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      const dialog = within(screen.getByTestId(ids.dialog));
      for (const role of ['button', 'combobox', 'table', 'group'] as const) {
        const found = dialog.queryAllByRole(role);
        expect(dialog.queryAllByRole(role, { name: /\S/u })).toHaveLength(found.length);
      }
      expect(screen.getByTestId(ids.rows).tabIndex).toBe(0);
    });
  });
});
