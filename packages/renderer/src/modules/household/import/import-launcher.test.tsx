// ------------------------------
// import-launcher.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  COMMAND_KIND,
  decodeFolio,
  fixedClock,
  localDate,
  PREFERENCE_COMMAND,
  RULE_COMMAND,
  STAGING_FAILURE_MESSAGES,
  type BudgetModel,
  type Clock,
  type Command,
  type Id,
  HOUSEHOLD_MODULE,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import {
  createMockHost,
  FILE_EVENT_KIND,
  SAVE_TRIGGER,
  type FileRef,
  type MockHost,
} from '@folio/host-api';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import malformedCsv from '#tests/fixtures/csv/malformed-date.csv?raw';
import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import pendingCsv from '#tests/fixtures/csv/pending-first.csv?raw';
import postedCsv from '#tests/fixtures/csv/pending-then-posted.csv?raw';
import tdCsv from '#tests/fixtures/csv/providers/td.csv?raw';
import unmatchedCsv from '#tests/fixtures/csv/unmatched-layout.csv?raw';
import { OWN_PROFILE } from '#tests/support/csv-import-profiles.js';
import {
  asciiBytes,
  countingIds,
  IMPORT_ACCOUNT,
  IMPORT_ACCOUNT_COMMANDS,
} from '#tests/support/import-budget.js';
import { describedAs, inventedCategoryId, inventedRuleId } from '#tests/support/invented-rules.js';
import { rulesCommands } from '#tests/support/rules-budget.js';
import { AppServicesProvider } from '../../../app/app-services.js';
import {
  closeModuleDialog,
  createAppStore,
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
import { PROFILE_PROBLEM_TEXT } from '../settings/settings-messages.js';
import { ImportLauncher } from './import-launcher.js';
import { DROP_TEXT, IMPORT_TEXT, MAPPING_TEXT, ROW_MARK_TEXT } from './import-messages.js';
import { openImport } from './import-request.js';
import { ImportDropOverlay } from './import-drop-overlay.js';

const ids = testIds.importCsv;
const { mapping } = ids;
const NEW_FORMAT = 'My credit union';
const NO_HEADER_CSV = '2026-12-03,Cafe,-4.50\n2026-12-04,Shop,-12.00\n';
const BANK_FILE: FileRef = { path: '/data/eq-bank.csv', name: 'eq-bank.csv' };
const BUDGET_FILE: FileRef = { path: '/data/Household.folio', name: 'Household.folio' };
const TD_FILE: FileRef = { path: '/data/td.csv', name: 'td.csv' };
const TODAY = localDate('2026-12-24');
let today = TODAY;
const clock: Clock = { ...fixedClock(TODAY), today: () => today };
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
 * Show the launcher over a budget, by default with the three accounts of the import budget.
 * @param commands - What fills the budget.
 * @returns The host, the app state and the open budget, with the dialog closed.
 */
async function openBudget(commands = IMPORT_ACCOUNT_COMMANDS): Promise<Opened> {
  const host = createMockHost();
  const store = createAppStore(clock);
  const timer = handTimer();
  const documents = createDocumentController(
    createHostSession(host, SHIPPED_REGISTRY),
    SHIPPED_REGISTRY,
    [],
    timer.timing,
  );
  host.controls.queueSaveDialog(BUDGET_FILE);
  const made = await documents.createBudget('Household 2027', [HOUSEHOLD_MODULE], commands);
  expect(made.ok).toBe(true);
  store.setState((state) => showOpenFile(state, BUDGET_FILE.name));
  // Strict, as the app mounts it, so an updater that is not pure runs twice.
  render(
    <StrictMode>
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
      </AppServicesProvider>
    </StrictMode>,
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
  choose(ids.account, name);
}

/**
 * Choose an option in a list.
 * @param testId - The list's test id.
 * @param name - The option's label.
 */
function choose(testId: string, name: string): void {
  fireEvent.click(screen.getByTestId(testId));
  fireEvent.click(screen.getByRole('option', { name }));
}

/**
 * Say what each column of a file Folio does not know is, without going on.
 * @param columns - The names of its date, description and amount columns.
 */
function matchColumns(columns: readonly [string, string, string]): void {
  const [date, description, amount] = columns;
  fireEvent.change(screen.getByTestId(mapping.field('name')), { target: { value: NEW_FORMAT } });
  choose(mapping.field('dateColumn'), date);
  fireEvent.click(screen.getByLabelText(description));
  choose(mapping.field('amountColumn'), amount);
}

/** @returns The dialog's Import button. */
function importButton(): HTMLButtonElement {
  return screen.getByTestId<HTMLButtonElement>(NEXT);
}

beforeEach(() => {
  // jsdom lays nothing out; without heights the table would have no rows in view.
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(34);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  today = TODAY;
  vi.restoreAllMocks();
});

describe('ImportLauncher', () => {
  describe('aStagedFile', () => {
    it('isSearchedForTransfersOnce', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      expect(importButton().disabled).toBe(false);
      const searches = opened.host.controls.fileEvents.filter(
        ({ kind }) => kind === FILE_EVENT_KIND.transfersMatched,
      );
      expect(searches).toHaveLength(1);
    });
  });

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
      expect(opened.store.getState().moduleDialog).toBeNull();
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

  describe('aBudgetWithRules', () => {
    it('showsEachSuggestedCategoryWithTheRuleBehindIt', async () => {
      drop(await openBudget(rulesCommands()), [[BANK_FILE, eqBankCsv]]);
      const rows = within(await screen.findByTestId(ids.rows)).getAllByRole('row');
      const rowOf = (description: string): HTMLElement | undefined =>
        rows.find((row) => row.textContent.includes(description));
      expect(rowOf('Example Broker')?.textContent).toContain(IMPORT_TEXT.uncategorized);
      const pay = within(rowOf('Direct deposit') ?? document.body).getByText('Pay');
      fireEvent.pointerEnter(pay);
      const tooltip = await screen.findByRole('tooltip');
      expect(tooltip.textContent).toBe(IMPORT_TEXT.chosenByRule('“direct deposit”'));
    });
  });

  describe('importing', () => {
    it('addsTheRowsAndSaysHowMany', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(ROW_COUNT, 0, 0));
      const model = opened.documents.current?.store.getState().model;
      expect(model?.transactions).toHaveLength(ROW_COUNT);
      fireEvent.click(screen.getByTestId(NEXT));
      expect(opened.store.getState().moduleDialog).toBeNull();
    });
  });

  describe('thePreview', () => {
    it('hasATitledSummaryThatClosesAndATitledListThatDoesNot', async () => {
      await chooseFile(await openDialog(), eqBankCsv);
      const summary = screen.getByRole('button', { name: IMPORT_TEXT.summary });
      expect(summary.getAttribute('aria-expanded')).toBe('true');
      expect(within(screen.getByTestId(ids.summary)).getByTestId(ids.months)).toBeDefined();
      fireEvent.click(summary);
      expect(screen.queryByTestId(ids.months)).toBeNull();
      const list = screen.getByRole('region', { name: IMPORT_TEXT.transactions });
      expect(within(list).getByTestId(ids.rows)).toBeDefined();
      expect(within(list).queryByRole('button', { name: IMPORT_TEXT.transactions })).toBeNull();
    });
  });

  describe('theSameFileAgain', () => {
    it('skipsEveryRowUntilOneIsKept', async () => {
      const opened = await openDialog();
      await chooseFile(opened, eqBankCsv);
      fireEvent.click(importButton());
      act(() => {
        opened.store.setState(closeModuleDialog);
      });
      act(() => {
        opened.store.setState((state) => openImport(state));
      });
      await chooseFile(opened, eqBankCsv);
      expect(importButton().disabled).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: IMPORT_TEXT.summary }));
      expect(screen.queryByTestId(ids.months)).toBeNull();
      expect(screen.getByText(IMPORT_TEXT.nothingToAdd)).toBeDefined();
      const [box] = within(screen.getByTestId(ids.rows)).getAllByRole('checkbox');
      expect(box?.getAttribute('aria-label')).toContain(formatDayLabel(localDate('2026-12-23')));
      const model = opened.documents.current?.store.getState().model;
      fireEvent.click(box ?? document.body);
      expect(screen.getByText(ROW_MARK_TEXT.duplicateKept)).toBeDefined();
      expect(opened.documents.current?.store.getState().model).toBe(model);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(1, 0, 0));
    });
  });

  describe('aFileWithPendingRowsThenThePostedOnes', () => {
    /**
     * @param on - The day the second file is chosen.
     * @returns The app with the first file imported and the second one in the preview.
     */
    async function previewPosted(on = TODAY): Promise<Opened> {
      const opened = await openDialog();
      act(() => {
        opened.documents.current?.dispatch({
          kind: PREFERENCE_COMMAND.saveProviderProfile,
          profile: OWN_PROFILE,
        });
      });
      await chooseFile(opened, pendingCsv);
      chooseAccount(IMPORT_ACCOUNT.unset.name);
      expect(screen.getByTestId(ids.warning('pending')).textContent).toContain(
        IMPORT_TEXT.pendingRows(1),
      );
      expect(screen.queryByText(IMPORT_TEXT.columnReplace)).toBeNull();
      fireEvent.click(screen.getByTestId(ids.keep(3)));
      fireEvent.click(screen.getByTestId(ids.keep(3)));
      fireEvent.click(importButton());
      act(() => {
        opened.store.setState(closeModuleDialog);
      });
      act(() => {
        opened.store.setState((state) => openImport(state));
      });
      today = on;
      await chooseFile(opened, postedCsv);
      return opened;
    }

    it('replacesTheSureOnesAndTheOneThePersonChose', async () => {
      const opened = await previewPosted();
      expect(screen.getAllByText(ROW_MARK_TEXT.replaces)).toHaveLength(2);
      expect(screen.getByTestId(ids.warning('unresolved')).textContent).toContain(
        IMPORT_TEXT.unresolved(2),
      );
      fireEvent.click(screen.getByTestId(ids.replace(5)));
      expect(screen.getAllByText(ROW_MARK_TEXT.replaces)).toHaveLength(3);
      expect(screen.getByTestId(ids.warning('unresolved')).textContent).toContain(
        IMPORT_TEXT.unresolved(1),
      );
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(1, 3, 0));
      const model = opened.documents.current?.store.getState().model;
      expect(model?.transactions.map(({ amount, pending }) => [amount, pending])).toEqual([
        [-4_510, false],
        [-450, false],
        [-450, false],
        [-4_800, false],
        [-10_000, true],
        [120_000, false],
      ]);
    });

    it('namesARuleOnlyForARowThatTakesItsCategory', async () => {
      const opened = await previewPosted();
      const rule: Command = {
        kind: RULE_COMMAND.addRule,
        id: inventedRuleId(90),
        profileId: null,
        conditions: [describedAs('corner cafe')],
        categoryId: inventedCategoryId(1),
      };
      act(() => {
        [...rulesCommands().slice(1), rule].forEach((command) => {
          expect(opened.documents.current?.dispatch(command).ok).toBe(true);
        });
      });
      fireEvent.click(screen.getByTestId(`${ids.dialog}-back`));
      await chooseFile(opened, postedCsv);
      const categoryCell = (): HTMLElement =>
        within(screen.getByTestId(ids.row(3))).getAllByRole('cell')[3] ?? document.body;
      expect(categoryCell().textContent).toBe(IMPORT_TEXT.keepsCategory);
      expect(within(categoryCell()).queryByRole('note')).toBeNull();
      fireEvent.click(screen.getByTestId(ids.replace(3)));
      fireEvent.pointerEnter(within(categoryCell()).getByRole('note'));
      const tooltip = await screen.findByRole('tooltip');
      expect(tooltip.textContent).toBe(IMPORT_TEXT.chosenByRule('“corner cafe”'));
    });

    it('logsOnlyCounts', async () => {
      const opened = await previewPosted();
      fireEvent.click(importButton());
      expect(
        opened.host.controls.fileEvents.filter(
          ({ kind }) => kind === FILE_EVENT_KIND.pendingImported,
        ),
      ).toEqual([
        { kind: FILE_EVENT_KIND.pendingImported, added: 4, replaced: 0, cleared: 0, leftOut: 1 },
        { kind: FILE_EVENT_KIND.pendingImported, added: 0, replaced: 2, cleared: 0, leftOut: 0 },
      ]);
    });

    it('removesTheOnesALaterFileNoLongerHasUnlessKept', async () => {
      const opened = await previewPosted(localDate('2026-12-30'));
      const box = screen.getByTestId<HTMLInputElement>(ids.clear(0));
      expect(box.getAttribute('aria-label')).toContain('Fuel Stop Hold, -$100.00');
      expect(screen.getByTestId(ids.missing).textContent).toContain('Fuel Stop Hold');
      const warning = screen.getByRole('region', { name: IMPORT_TEXT.missing });
      expect(warning.textContent).toContain(IMPORT_TEXT.missingNote);
      expect(within(warning).getByTestId(ids.missing)).toBeDefined();
      expect(within(warning).queryByTestId(ids.months)).toBeNull();
      const overdue = (): string | null =>
        screen.getByTestId(ids.warning('unresolved')).textContent;
      expect(overdue()).toContain(IMPORT_TEXT.unresolved(1));
      fireEvent.click(box);
      expect(overdue()).toContain(IMPORT_TEXT.unresolved(2));
      fireEvent.click(box);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(2, 2, 1));
      const model = opened.documents.current?.store.getState().model;
      expect(model?.transactions.some((row) => row.description === 'Fuel Stop Hold')).toBe(false);
      expect(opened.host.controls.fileEvents).toContainEqual({
        kind: FILE_EVENT_KIND.pendingImported,
        added: 0,
        replaced: 2,
        cleared: 1,
        leftOut: 0,
      });
    });

    it('canBeImportedAgainOnALaterDayOnlyToRecordWhatIsStillPending', async () => {
      const opened = await openDialog();
      act(() => {
        opened.documents.current?.dispatch({
          kind: PREFERENCE_COMMAND.saveProviderProfile,
          profile: OWN_PROFILE,
        });
      });
      const importAgain = async (): Promise<void> => {
        act(() => {
          opened.store.setState(closeModuleDialog);
        });
        act(() => {
          opened.store.setState((state) => openImport(state));
        });
        await chooseFile(opened, pendingCsv);
      };
      await chooseFile(opened, pendingCsv);
      chooseAccount(IMPORT_ACCOUNT.unset.name);
      fireEvent.click(importButton());
      await importAgain();
      expect(screen.getByText(IMPORT_TEXT.nothingToAdd)).toBeDefined();
      expect(importButton().disabled).toBe(true);
      today = localDate('2026-12-26');
      await importAgain();
      expect(screen.getByText(IMPORT_TEXT.onlyRelisted(4))).toBeDefined();
      fireEvent.click(importButton());
      const model = opened.documents.current?.store.getState().model;
      expect(model?.transactions.filter((row) => row.pendingSeenOn === today)).toHaveLength(4);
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

  describe('aFileFolioDoesNotKnow', () => {
    const COLUMNS = ['Posting', 'Details', 'Value'] as const;

    it('asksWhatItsColumnsAreAndSavesTheFormatOnlyAtImport', async () => {
      const opened = await openDialog();
      const current = (): BudgetModel | undefined =>
        opened.documents.current?.store.getState().model;
      const before = current();
      await chooseFile(opened, unmatchedCsv);
      expect(screen.getByText(MAPPING_TEXT.progress)).toBeDefined();
      matchColumns(COLUMNS);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.provider).textContent).toContain(NEW_FORMAT);
      expect(screen.getByText(MAPPING_TEXT.progressCheck)).toBeDefined();
      chooseAccount(IMPORT_ACCOUNT.unset.name);
      expect(current()).toBe(before);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(2, 0, 0));
      expect(current()?.householdPreferences.providerProfiles).toMatchObject([
        { name: NEW_FORMAT },
      ]);
      expect(current()?.transactions).toHaveLength(2);
    });

    it('isKnownTheNextTime', async () => {
      const opened = await openDialog();
      await chooseFile(opened, unmatchedCsv);
      matchColumns(COLUMNS);
      fireEvent.click(importButton());
      chooseAccount(IMPORT_ACCOUNT.unset.name);
      fireEvent.click(importButton());
      drop(opened, [[TD_FILE, unmatchedCsv.replaceAll('2026-12-0', '2026-12-1')]]);
      fireEvent.click(importButton());
      expect((await screen.findByTestId(ids.provider)).textContent).toBe(NEW_FORMAT);
      expect(screen.getByTestId(ids.account).textContent).toContain(IMPORT_ACCOUNT.unset.name);
    });

    it('keepsTheAnswersWhenComingBackFromThePreview', async () => {
      const opened = await openDialog();
      await chooseFile(opened, unmatchedCsv);
      matchColumns(COLUMNS);
      fireEvent.click(importButton());
      fireEvent.click(screen.getByTestId(`${ids.dialog}-back`));
      const name = screen.getByTestId<HTMLInputElement>(mapping.field('name'));
      expect(name.value).toBe(NEW_FORMAT);
      expect(screen.getByTestId(mapping.field('dateColumn')).textContent).toContain('Posting');
      fireEvent.click(screen.getByTestId(`${ids.dialog}-back`));
      expect(screen.getByTestId(ids.chooseFile)).toBeDefined();
    });

    it('readsOneThatStartsWithATransaction', async () => {
      const opened = await openDialog();
      await chooseFile(opened, NO_HEADER_CSV);
      const isNamed = screen.getByTestId<HTMLInputElement>(mapping.field('hasHeaderRow'));
      expect(isNamed.checked).toBe(false);
      matchColumns(['Column 1', 'Column 2', 'Column 3']);
      fireEvent.click(importButton());
      chooseAccount(IMPORT_ACCOUNT.unset.name);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(2, 0, 0));
      drop(opened, [[TD_FILE, NO_HEADER_CSV.replaceAll('2026-12-0', '2026-12-1')]]);
      fireEvent.click(importButton());
      expect((await screen.findByTestId(ids.provider)).textContent).toBe(NEW_FORMAT);
    });

    it('readsOneWithTextAboveItsColumnNames', async () => {
      await chooseFile(await openDialog(), `Account 1234\n${unmatchedCsv}`);
      expect(screen.queryByTestId(mapping.field('hasHeaderRow'))).toBeNull();
      matchColumns(COLUMNS);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.provider).textContent).toContain(NEW_FORMAT);
    });

    it('refusesOneWithTextAboveATransactionRatherThanLosingIt', async () => {
      await chooseFile(await openDialog(), `Account 1234\n${NO_HEADER_CSV}`);
      const text = screen.getByTestId(ids.fileProblem).textContent;
      expect(text).toContain('no line with the column names');
    });

    it('saysWhenAColumnCannotBeChosen', async () => {
      const opened = await openDialog();
      await chooseFile(opened, unmatchedCsv);
      expect(screen.queryByText(MAPPING_TEXT.unlisted)).toBeNull();
      fireEvent.click(screen.getByTestId(`${ids.dialog}-back`));
      await chooseFile(opened, 'When,What,Amount,Amount\n2026-12-01,Cafe,1.00,2.00\n');
      expect(screen.getByText(MAPPING_TEXT.unlisted)).toBeDefined();
    });

    it('canBeImportedAgainAfterARefusalWithTheFormatSavedOnce', async () => {
      const opened = await openDialog();
      await chooseFile(opened, unmatchedCsv);
      matchColumns(COLUMNS);
      fireEvent.click(importButton());
      chooseAccount(IMPORT_ACCOUNT.unset.name);
      const { id } = IMPORT_ACCOUNT.unset;
      const on = localDate('2026-12-24');
      act(() => {
        opened.documents.current?.dispatch({ kind: COMMAND_KIND.archiveAccount, id, on });
      });
      fireEvent.click(importButton());
      expect(screen.queryByTestId(ids.added)).toBeNull();
      act(() => {
        opened.documents.current?.dispatch({ kind: COMMAND_KIND.unarchiveAccount, id, on });
      });
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.added).textContent).toBe(IMPORT_TEXT.added(2, 0, 0));
      const model = opened.documents.current?.store.getState().model;
      expect(model?.householdPreferences.providerProfiles).toHaveLength(1);
      expect(model?.transactions).toHaveLength(2);
    });

    it('saysWhatToCorrectUnderTheFields', async () => {
      await chooseFile(await openDialog(), unmatchedCsv);
      fireEvent.click(importButton());
      expect(screen.getByText(PROFILE_PROBLEM_TEXT.required)).toBeDefined();
      expect(screen.getByTestId(mapping.notReady).textContent).toBe(MAPPING_TEXT.notReady);
      matchColumns(COLUMNS);
      fireEvent.change(screen.getByTestId(mapping.field('name')), { target: { value: 'eq bank' } });
      fireEvent.click(importButton());
      expect(screen.getByText(PROFILE_PROBLEM_TEXT.nameTaken)).toBeDefined();
    });

    it('namesTheRowThatCannotBeReadAndQuotesNothingFromIt', async () => {
      const opened = await openDialog();
      await chooseFile(opened, `${unmatchedCsv.trim()}\n12 of May,Cafe,-1.00\n`);
      matchColumns(COLUMNS);
      fireEvent.click(importButton());
      const text = screen.getByTestId(mapping.unreadable).textContent;
      expect(text).toContain('Row 4');
      expect(text).not.toContain('12 of May');
    });

    it('hasAnAccessibleNameOnEveryControl', async () => {
      await chooseFile(await openDialog(), unmatchedCsv);
      const dialog = within(screen.getByTestId(ids.dialog));
      for (const role of ['button', 'combobox', 'table', 'textbox', 'switch'] as const) {
        const found = dialog.getAllByRole(role);
        expect(dialog.queryAllByRole(role, { name: /\S/u })).toHaveLength(found.length);
      }
    });
  });

  describe('aNewBankOfTheAccountItOpenedFrom', () => {
    it('suggestsTheNameTheAccountHasAndKeepsTheAccount', async () => {
      const opened = await openDialog(IMPORT_ACCOUNT.unset.id);
      const typed = opened.documents.current?.dispatch({
        kind: COMMAND_KIND.updateAccount,
        id: IMPORT_ACCOUNT.unset.id,
        changes: { household: { provider: NEW_FORMAT } },
      });
      expect(typed?.ok).toBe(true);
      await chooseFile(opened, unmatchedCsv);
      const name = screen.getByTestId<HTMLInputElement>(mapping.field('name'));
      expect(name.value).toBe(NEW_FORMAT);
      matchColumns(['Posting', 'Details', 'Value']);
      fireEvent.click(importButton());
      expect(screen.getByTestId(ids.account).textContent).toContain(IMPORT_ACCOUNT.unset.name);
      expect(importButton().disabled).toBe(false);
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
      const decoded = await decodeFolio(written, { registry: SHIPPED_REGISTRY, digest: webDigest });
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
