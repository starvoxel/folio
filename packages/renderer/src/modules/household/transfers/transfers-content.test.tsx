// ------------------------------
// transfers-content.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  applyCommand,
  findTransfers,
  id,
  localDate,
  money,
  TRANSFER_DECISION,
  TRANSFER_DESTINATION,
  yearMonth,
  type BudgetModel,
  type Transaction,
  type YearMonth,
} from '@folio/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { countingIds } from '#tests/support/import-budget.js';
import { contextWith } from '#tests/support/run-command.js';
import { click } from '#tests/support/show-section.js';
import { TRANSFER_TRANSACTION, transferBudget } from '#tests/support/transfer-budget.js';
import { formatMonthLabel } from '../../../app/month-label.js';
import { testIds } from '../../../app/test-ids.js';
import { TransfersContent } from './transfers-content.js';
import { TRANSFERS_TEXT } from './transfers-messages.js';

const NOVEMBER = yearMonth('2026-11');
const ids = testIds.transfers;
const { sent, received, rent, sentEarly, receivedLate } = TRANSFER_TRANSACTION;

/**
 * Show the view over a budget that its commands change.
 * @param budget - The budget to start with.
 * @param closed - The closed months the commands are checked against.
 * @param marked - The closed months the search knows of, which mark a pair as closed.
 * @returns A reader of the budget as it is now.
 */
function showTransfers(
  budget: BudgetModel,
  closed: readonly YearMonth[] = [],
  marked: readonly YearMonth[] = [],
): () => BudgetModel {
  let current = budget;
  const nextId = countingIds();
  const Host = (): ReactElement => {
    const [model, setModel] = useState(budget);
    return (
      <TransfersContent
        model={model}
        matches={findTransfers(model, marked)}
        month={NOVEMBER}
        ids={nextId}
        onCommand={(command) => {
          const applied = applyCommand(current, command, {
            ...contextWith(),
            lockedMonths: closed,
          });
          if (!applied.ok) {
            return applied.error;
          }
          current = applied.value.model;
          setModel(current);
          return null;
        }}
      />
    );
  };
  render(<Host />);
  return () => current;
}

beforeEach(() => {
  // jsdom lays nothing out; without heights no row would be in view.
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(34);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('TransfersContent', () => {
  describe('aSuggestion', () => {
    it('isConfirmedThenUnpairedWithTheOutcomeAnnouncedAndFocusOnTheTitle', () => {
      const model = showTransfers(transferBudget());
      click(ids.confirm(1));
      expect(model().transfers).toMatchObject([
        {
          kind: TRANSFER_DECISION.confirmed,
          from: { transactionId: sent.id },
          to: { transactionId: received.id },
        },
      ]);
      expect(screen.getByTestId(ids.status).textContent).toBe(TRANSFERS_TEXT.confirmed);
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: TRANSFERS_TEXT.title }),
      );
      click(ids.undo(1));
      expect(model().transfers).toEqual([]);
      expect(screen.getByTestId(ids.confirm(1))).toBeDefined();
    });

    it('isNotSuggestedAgainOnceDismissedAndTheNextMatchTakesItsPlace', () => {
      const model = showTransfers(transferBudget());
      expect(screen.getByTestId(ids.confirm(2))).toBeDefined();
      click(ids.dismiss(1));
      expect(model().transfers).toMatchObject([{ kind: TRANSFER_DECISION.dismissed }]);
      expect(screen.getByTestId(ids.confirm(1))).toBeDefined();
      expect(screen.queryByTestId(ids.confirm(2))).toBeNull();
    });
  });

  describe('everyButtonOfARow', () => {
    it('hasANameThatStartsWithItsLabelAndDiffersFromTheOthers', () => {
      // The same accounts, days and descriptions as the first pair; only the amounts differ.
      const twin = (n: number, of: Transaction, cents: number): Transaction => ({
        ...of,
        id: id<'Transaction'>(`eeeeeeee-0000-4000-8000-00000000000${String(n)}`),
        amount: money(cents),
        lines: of.lines.map((line) => ({ ...line, amount: money(cents) })),
      });
      const budget = transferBudget();
      const twins = [twin(1, sent, -20_000), twin(2, received, 20_000)];
      showTransfers({ ...budget, transactions: [...budget.transactions, ...twins] });
      const names = screen
        .getAllByRole('button')
        .map((button) => [button.getAttribute('aria-label') ?? '', button.textContent] as const);
      for (const [name, label] of names) {
        expect(name.startsWith(label)).toBe(true);
      }
      expect(new Set(names.map(([name]) => name)).size).toBe(names.length);
    });
  });

  describe('twoTransactionsFarApart', () => {
    it('canBePairedByHandFromEitherSide', () => {
      const model = showTransfers(transferBudget());
      // The month's newest line is the late arrival; its other side is in August.
      click(ids.open(1));
      expect(screen.getByTestId(ids.fact('description')).textContent).toBe(
        receivedLate.description,
      );
      click(ids.pair(1));
      expect(model().transfers).toMatchObject([
        { from: { transactionId: sentEarly.id }, to: { transactionId: receivedLate.id } },
      ]);
    });
  });

  describe('moneyOutWithNoOtherSide', () => {
    it('canBeMarkedAsSpendingAndUnmarked', () => {
      const model = showTransfers(transferBudget());
      click(ids.open(5));
      expect(screen.getByText(TRANSFERS_TEXT.noCandidates)).toBeDefined();
      click(ids.countsAsOption(TRANSFER_DESTINATION.spending));
      click(ids.mark);
      expect(model().transfers).toMatchObject([
        {
          kind: TRANSFER_DECISION.markedOut,
          from: { transactionId: rent.id },
          destination: { kind: TRANSFER_DESTINATION.spending },
        },
      ]);
      click(ids.undo(3));
      expect(model().transfers).toEqual([]);
    });
  });

  describe('moneyIn', () => {
    it('cannotBeMarkedAsATransferOut', () => {
      showTransfers(transferBudget());
      click(ids.open(1));
      expect(screen.queryByTestId(ids.mark)).toBeNull();
    });
  });

  describe('aRefusedDecision', () => {
    it('namesTheClosedMonthAndChangesNothing', () => {
      const budget = transferBudget();
      const model = showTransfers(budget, [NOVEMBER]);
      click(ids.confirm(1));
      expect(screen.getByTestId(ids.error).textContent).toContain(formatMonthLabel(NOVEMBER));
      expect(screen.getByTestId(ids.status).textContent).toBe('');
      expect(model()).toBe(budget);
    });

    it('isSaidBesideTheOpenTransactionWhenItCameFromThere', () => {
      showTransfers(transferBudget(), [NOVEMBER]);
      click(ids.open(1));
      click(ids.pair(1));
      const detail = screen.getByRole('region', { name: TRANSFERS_TEXT.lineTitle });
      expect(within(detail).getByTestId(ids.error)).toBeDefined();
      expect(screen.getAllByTestId(ids.error)).toHaveLength(1);
    });
  });

  describe('aPairWithASideInAClosedMonth', () => {
    it('namesTheMonthAndHasNoButtons', () => {
      const october = yearMonth('2026-10');
      const budget = transferBudget();
      const transactions = [{ ...sent, date: localDate('2026-10-31') }, received];
      showTransfers({ ...budget, transactions }, [october], [october]);
      const list = screen.getByTestId(ids.list);
      expect(list.textContent).toContain(formatMonthLabel(october));
      expect(within(list).queryAllByRole('button')).toEqual([]);
    });
  });

  describe('theSameOutcomeTwice', () => {
    it('isAnnouncedEachTime', () => {
      showTransfers(transferBudget());
      click(ids.dismiss(1));
      const first = screen.getByText(TRANSFERS_TEXT.dismissed);
      click(ids.dismiss(1));
      expect(screen.getByText(TRANSFERS_TEXT.dismissed)).not.toBe(first);
    });
  });

  describe('aBudgetWithNoTransactions', () => {
    it('saysWhenASuggestionAppearsAndShowsNoTables', () => {
      showTransfers({ ...transferBudget(), transactions: [] });
      expect(screen.queryAllByRole('table')).toEqual([]);
      expect(screen.getByText(TRANSFERS_TEXT.noLines)).toBeDefined();
    });
  });

  describe('aTransactionOpenedAndLeft', () => {
    it('changesNothing', () => {
      const budget = transferBudget();
      const model = showTransfers(budget);
      click(ids.open(1));
      expect(document.activeElement).toBe(screen.getByTestId(ids.back));
      click(ids.back);
      expect(screen.getByTestId(ids.lines)).toBeDefined();
      expect(model()).toBe(budget);
    });
  });
});
