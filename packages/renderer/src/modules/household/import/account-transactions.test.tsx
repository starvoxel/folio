// ------------------------------
// account-transactions.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  fixedClock,
  HOUSEHOLD_MODULE,
  localDate,
  TRANSACTION_COMMAND,
  type BudgetModel,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import {
  createMockHost,
  FILE_EVENT_KIND,
  PENDING_OUTCOME,
  type FileEvent,
  type FileRef,
} from '@folio/host-api';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  countingIds,
  IMPORT_ACCOUNT,
  IMPORT_ACCOUNT_COMMANDS,
} from '#tests/support/import-budget.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { AppServicesProvider } from '../../../app/app-services.js';
import { createAppStore } from '../../../app/app-state.js';
import { testIds } from '../../../app/test-ids.js';
import { useOpenBudget } from '../../../app/use-open-budget.js';
import { createDocumentController } from '../../../session/document-controller.js';
import { createHostSession } from '../../../session/host-session.js';
import { AppRoot } from '../../../ui/fluent/index.js';
import { AccountTransactions } from './account-transactions.js';
import { IMPORT_ENTRY_TEXT } from './import-messages.js';

const ids = testIds.accounts.detail;
const ACCOUNT = IMPORT_ACCOUNT.matching;
const BUDGET_FILE: FileRef = { path: '/data/Household.folio', name: 'Household.folio' };
const clock = fixedClock(localDate('2026-12-24'));
const overdue = { ...inventedTransaction(1, ACCOUNT.id, localDate('2026-12-01')), pending: true };
const recent = { ...inventedTransaction(2, ACCOUNT.id, localDate('2026-12-19')), pending: true };
const posted = inventedTransaction(3, ACCOUNT.id, localDate('2026-12-20'));

/** What a test reads after it acts on the card. */
interface Shown {
  readonly model: () => BudgetModel | undefined;
  readonly events: () => readonly FileEvent[];
}

/**
 * Show the card of an account that has two pending transactions and a posted one.
 * @param isArchived - Whether the account can only be read.
 * @returns Readers of the budget and the log.
 */
async function showCard(isArchived = false): Promise<Shown> {
  const host = createMockHost();
  const documents = createDocumentController(
    createHostSession(host, SHIPPED_REGISTRY),
    SHIPPED_REGISTRY,
    [],
  );
  host.controls.queueSaveDialog(BUDGET_FILE);
  await documents.createBudget('Household 2027', [HOUSEHOLD_MODULE], IMPORT_ACCOUNT_COMMANDS);
  documents.current?.dispatch({
    kind: TRANSACTION_COMMAND.confirmImport,
    accountId: ACCOUNT.id,
    providerId: 'eq-bank',
    transactions: [recent, overdue, posted],
    importedOn: localDate('2026-12-31'),
    relisted: [],
    cleared: [],
    replacements: [],
    knownBalances: [],
  });
  const OpenCard = (): ReactElement | null => {
    const model = useOpenBudget()?.state.model;
    const account = model?.accounts.find(({ id }) => id === ACCOUNT.id);
    return model === undefined || account === undefined ? null : (
      <AccountTransactions
        model={model}
        account={account}
        isArchived={isArchived}
        onCommand={() => undefined}
      />
    );
  };
  render(
    <AppServicesProvider
      services={{
        host,
        store: createAppStore(clock),
        cspNonce: undefined,
        formFactor: 'desktop',
        input: { pointer: 'fine', hover: true },
        clock,
        ids: countingIds(),
        documents,
      }}
    >
      <AppRoot themePreference="light" cspNonce={undefined}>
        <OpenCard />
      </AppRoot>
    </AppServicesProvider>,
  );
  return {
    model: () => documents.current?.store.getState().model,
    events: () => host.controls.fileEvents,
  };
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

describe('AccountTransactions', () => {
  describe('pendingTransactions', () => {
    it('areCountedListedAndMarkedWhenOverdue', async () => {
      await showCard();
      expect(screen.getByText(IMPORT_ENTRY_TEXT.imported(3))).toBeDefined();
      expect(screen.getAllByText(IMPORT_ENTRY_TEXT.pending)).toHaveLength(2);
      expect(screen.getAllByText(IMPORT_ENTRY_TEXT.unresolved)).toHaveLength(1);
      expect(screen.getByTestId(ids.pendingRemove(1)).getAttribute('aria-label')).toContain(
        overdue.description,
      );
    });
  });

  describe('removingOne', () => {
    it('takesItOutMovesFocusAndLogsOnlyTheOutcome', async () => {
      const { model, events } = await showCard();
      fireEvent.click(screen.getByTestId(ids.pendingRemove(1)));
      expect(model()?.transactions.map(({ id }) => id)).toEqual([recent.id, posted.id]);
      expect(screen.getByTestId(ids.pendingStatus).textContent).toBe(
        IMPORT_ENTRY_TEXT.pendingRemoved,
      );
      expect(document.activeElement?.textContent).toBe(IMPORT_ENTRY_TEXT.cardTitle);
      expect(events().at(-1)).toEqual({
        kind: FILE_EVENT_KIND.pendingSettled,
        outcome: PENDING_OUTCOME.removed,
      });
    });
  });

  describe('keepingOne', () => {
    it('makesItPosted', async () => {
      const { model, events } = await showCard();
      fireEvent.click(screen.getByTestId(ids.pendingKeep(1)));
      expect(model()?.transactions.map(({ pending }) => pending)).toEqual([true, false, false]);
      expect(events().at(-1)).toEqual({
        kind: FILE_EVENT_KIND.pendingSettled,
        outcome: PENDING_OUTCOME.kept,
      });
    });
  });

  describe('anArchivedAccount', () => {
    it('listsThemWithNoButtons', async () => {
      await showCard(true);
      expect(screen.getByTestId(ids.pending)).toBeDefined();
      expect(screen.queryAllByRole('button')).toEqual([]);
    });
  });
});
