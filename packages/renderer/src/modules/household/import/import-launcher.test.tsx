// ------------------------------
// import-launcher.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  decodeFolio,
  fixedClock,
  localDate,
  STAGING_FAILURE_MESSAGES,
  type Id,
  HOUSEHOLD_MODULE,
} from '@folio/core';
import { createMockHost, SAVE_TRIGGER, type FileRef, type MockHost } from '@folio/host-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import malformedCsv from '#tests/fixtures/csv/malformed-date.csv?raw';
import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import tdCsv from '#tests/fixtures/csv/providers/td.csv?raw';
import {
  asciiBytes,
  countingIds,
  IMPORT_ACCOUNT,
  IMPORT_ACCOUNT_COMMANDS,
} from '#tests/support/import-budget.js';
import { AppServicesProvider } from '../../../app/app-services.js';
import {
  closeImport,
  createAppStore,
  openImport,
  showOpenFile,
  type AppStore,
} from '../../../app/app-state.js';
import { formatDayLabel } from '../../../app/month-label.js';
import { testIds } from '../../../app/test-ids.js';
import {
  createDocumentController,
  type DocumentController,
  type SaveTimingDeps,
} from '../../../session/document-controller.js';
import { createHostSession } from '../../../session/host-session.js';
import { minutesToMs } from '../../../session/save-timing.js';
import { webDigest } from '../../../session/web-digest.js';
import { AppRoot } from '../../../ui/fluent/index.js';
import { ImportDropOverlay } from './import-drop-overlay.js';
import { ImportLauncher } from './import-launcher.js';
import { DROP_TEXT, IMPORT_TEXT, ROW_MARK_TEXT } from './import-messages.js';

const ids = testIds.importCsv;
const BANK_FILE: FileRef = { path: '/data/eq-bank.csv', name: 'eq-bank.csv' };
const BUDGET_FILE: FileRef = { path: '/data/Household.folio', name: 'Household.folio' };
const TD_FILE: FileRef = { path: '/data/td.csv', name: 'td.csv' };
const clock = fixedClock(localDate('2026-12-24'));
const ROW_COUNT = eqBankCsv.trim().split('\n').length - 1;
const NEXT = `${ids.dialog}-next`;
const GAP_MS = minutesToMs(5);

interface Opened {
  readonly host: MockHost;
  readonly store: AppStore;
  readonly documents: DocumentController;
  /** Moves the clock the saves use, running the timer that comes due. */
  readonly passTime: (ms: number) => void;
}

/** The clock and the one timer that saves are timed with, moved by hand. */
function handTimer(): { readonly timing: SaveTimingDeps; readonly pass: (ms: number) => void } {
  let now = 0;
  let due: { readonly at: number; readonly run: () => void } | null = null;
  return {
    timing: {
      nowMs: () => now,
      startTimer: (run, delayMs) => {
        due = { at: now + delayMs, run };
        return () => {
          due = null;
        };
      },
      timing: () => ({ autosaveMs: GAP_MS, minGapMs: GAP_MS }),
    },
    pass: (ms) => {
      now += ms;
      if (due !== null && due.at <= now) {
        const { run } = due;
        due = null;
        run();
      }
    },
  };
}

/**
 * Show the launcher over a budget with the three accounts of the import budget.
 * @returns The host, the app state and the open budget, with the dialog closed.
 */
async function openBudget(): Promise<Opened> {
  const host = createMockHost();
  const store = createAppStore(clock);
  const timer = handTimer();
  const documents = createDocumentController(createHostSession(host), timer.timing);
  host.controls.queueSaveDialog(BUDGET_FILE);
  const made = await documents.createBudget(
    'Household 2027',
    [HOUSEHOLD_MODULE],
    IMPORT_ACCOUNT_COMMANDS,
  );
  expect(made.ok).toBe(true);
  store.setState((state) => showOpenFile(state, BUDGET_FILE.name));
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
        <ImportDropOverlay />
      </AppRoot>
    </AppServicesProvider>,
  );
  return { host, store, documents, passTime: timer.pass };
}

/**
 * Show the import dialog, as Import CSV does.
 * @param accountId - The account to start with, as the account detail does.
 * @returns The host, the app state and the open budget.
 */
async function openDialog(accountId: Id<'Account'> | null = null): Promise<Opened> {
  const opened = await openBudget();
  act(() => {
    opened.store.setState((state) => openImport(state, { files: [], accountId }));
  });
  return opened;
}

/**
 * Drop files on the window.
 * @param opened - The app.
 * @param files - The files' references and texts.
 */
function drop(opened: Opened, files: readonly (readonly [FileRef, string])[]): void {
  files.forEach(([file, text]) => {
    opened.host.controls.putFile(file.path, asciiBytes(text));
  });
  act(() => {
    opened.host.controls.emitFilesDropped(files.map(([file]) => file));
  });
}

/**
 * @param opened - The app.
 * @returns The saves an import asked for, as the host logged them.
 */
function importSaves(opened: Opened): number {
  return opened.host.controls.fileEvents.filter(
    (event) => 'trigger' in event && event.trigger === SAVE_TRIGGER.import,
  ).length;
}

/**
 * Choose a file in the dialog's first step, and wait until it has been read.
 * @param opened - The open dialog.
 * @param text - The file's text.
 */
async function chooseFile(opened: Opened, text: string): Promise<void> {
  opened.host.controls.putFile(BANK_FILE.path, asciiBytes(text));
  opened.host.controls.queueOpenDialog([BANK_FILE]);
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
      expect(opened.store.getState().importRequest).toBeNull();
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
      expect(opened.store.getState().importRequest).toBeNull();
    });
  });

  describe('theSameFileAgain', () => {
    it('skipsEveryRowUntilOneIsKept', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      fireEvent.click(importButton());
      act(() => {
        opened.store.setState(closeImport);
      });
      act(() => {
        opened.store.setState((state) => openImport(state));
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

  describe('aDragOverTheWindow', () => {
    const FILES = { dataTransfer: { types: ['Files'] } };
    // jsdom has no drag events, so the one that says where the drag went is a mouse event.
    const leaveFor = (relatedTarget: Element | null): void => {
      const init = { bubbles: true, relatedTarget };
      fireEvent(document.body, new MouseEvent('dragleave', init));
    };

    it('saysFilesWillBeImportedUntilTheyLeave', async () => {
      await openBudget();
      fireEvent.dragOver(document.body, FILES);
      expect(screen.getByTestId(ids.dropOverlay).textContent).toContain(DROP_TEXT.import.title);
      leaveFor(document.documentElement);
      expect(screen.queryByTestId(ids.dropOverlay)).not.toBeNull();
      leaveFor(null);
      expect(screen.queryByTestId(ids.dropOverlay)).toBeNull();
    });

    it('endsAtTheDrop', async () => {
      await openDialog();
      fireEvent.dragOver(document.body, FILES);
      expect(screen.queryByTestId(ids.dropOverlay)).not.toBeNull();
      fireEvent.drop(document.body, FILES);
      expect(screen.queryByTestId(ids.dropOverlay)).toBeNull();
    });

    it('neverStaysOnceTheMouseMovesAgain', async () => {
      await openBudget();
      fireEvent.dragOver(document.body, FILES);
      fireEvent.pointerMove(document.body);
      expect(screen.queryByTestId(ids.dropOverlay)).toBeNull();
    });

    it('promisesNoImportWithNoBudgetOpen', async () => {
      const { store } = await openBudget();
      act(() => {
        store.setState((state) => ({ ...state, fileName: null }));
      });
      fireEvent.dragOver(document.body, FILES);
      expect(screen.getByTestId(ids.dropOverlay).textContent).toContain(DROP_TEXT.noBudget.title);
    });

    it('ignoresWhatIsNotAFile', async () => {
      await openBudget();
      fireEvent.dragOver(document.body, { dataTransfer: { types: ['text/plain'] } });
      expect(screen.queryByTestId(ids.dropOverlay)).toBeNull();
    });
  });

  describe('cancellingTheFileDialog', () => {
    it('staysOnTheFirstStep', async () => {
      const opened = await openDialog();
      opened.host.controls.queueOpenDialog([]);
      fireEvent.click(screen.getByTestId(ids.chooseFile));
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByTestId<HTMLButtonElement>(ids.chooseFile).disabled).toBe(false);
    });
  });

  describe('twoFilesDroppedOnTheWindow', () => {
    it('openOneDialogThatChecksOneAfterTheOther', async () => {
      const opened = await openBudget();
      drop(opened, [
        [BANK_FILE, eqBankCsv],
        [TD_FILE, tdCsv],
      ]);
      expect((await screen.findByTestId(ids.file)).textContent).toBe(BANK_FILE.name);
      expect(screen.getByTestId(ids.waiting).textContent).toBe(IMPORT_TEXT.waiting(1));
      fireEvent.click(importButton());
      expect(importButton().textContent).toBe(IMPORT_TEXT.nextFile);
      fireEvent.click(importButton());
      expect((await screen.findByTestId(ids.file)).textContent).toBe(TD_FILE.name);
      expect(screen.queryByTestId(ids.waiting)).toBeNull();
      expect(screen.getByTestId(ids.account).textContent).toContain(IMPORT_ACCOUNT.other.name);
    });
  });

  describe('aFileDroppedWhileAnotherIsChecked', () => {
    it('waitsAndCanBeReachedByGoingBack', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      drop(opened, [[TD_FILE, tdCsv]]);
      expect(screen.getByTestId(ids.file).textContent).toBe(BANK_FILE.name);
      fireEvent.click(screen.getByTestId(`${ids.dialog}-back`));
      fireEvent.click(importButton());
      expect((await screen.findByTestId(ids.file)).textContent).toBe(TD_FILE.name);
    });
  });

  describe('openedFromAnAccount', () => {
    it('startsWithThatAccountWhateverTheProviderSuggests', async () => {
      const opened = await openDialog(IMPORT_ACCOUNT.unset.id);
      await chooseFile(opened, eqBankCsv);
      expect(screen.getByTestId(ids.account).textContent).toContain(IMPORT_ACCOUNT.unset.name);
    });
  });

  describe('anImportAfterTheMinimumGap', () => {
    it('isInTheFileOnDiskAtOnce', async () => {
      const opened = await openDialog();
      opened.passTime(GAP_MS);
      await chooseFile(opened, eqBankCsv);
      fireEvent.click(importButton());
      await opened.documents.settled();
      expect(importSaves(opened)).toBe(1);
      const written = opened.host.controls.fileBytes(BUDGET_FILE.path) ?? new Uint8Array();
      const decoded = await decodeFolio(written, { digest: webDigest });
      expect(decoded.ok && decoded.value.model.transactions).toHaveLength(ROW_COUNT);
    });
  });

  describe('twoImportsInsideTheGap', () => {
    it('areSavedOnceWhenItEnds', async () => {
      const opened = await openBudget();
      drop(opened, [
        [BANK_FILE, eqBankCsv],
        [TD_FILE, tdCsv],
      ]);
      await screen.findByTestId(ids.file);
      fireEvent.click(importButton());
      fireEvent.click(importButton());
      await screen.findByTestId(ids.file);
      fireEvent.click(importButton());
      opened.passTime(GAP_MS - 1);
      await opened.documents.settled();
      expect(importSaves(opened)).toBe(0);
      opened.passTime(1);
      await opened.documents.settled();
      expect(importSaves(opened)).toBe(1);
      expect(opened.documents.current?.store.getState().dirty).toBe(false);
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
