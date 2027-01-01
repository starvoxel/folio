// ------------------------------
// match-transfers.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { run } from '#tests/support/run-command.js';
import { unwrapResult } from '../../support/result.js';
import { SHIPPED_REGISTRY } from '../../startup.js';
import type { BudgetModel } from '../../budget/model.js';
import { createBudget } from '../../budget/create-budget.js';
import { fixedClock } from '../../domain/clock.js';
import { id, type Id } from '../../domain/id.js';
import { localDate, yearMonth, type YearMonth } from '../../domain/local-date.js';
import { money } from '../../domain/money.js';
import { NULL_SEAMS, type SeamRow } from './import/import-seams.js';
import { STATEMENT_ROW_KIND, type TransactionRow } from './import/read-statement.js';
import { includeRow, stageImport, type DraftRow } from './import/stage-import.js';
import { DEFAULT_PENDING_CLEAR_DAYS, DEFAULT_PENDING_DAYS } from './household-preferences.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS } from './import/suspicious-checks.js';
import { findTransfers, openLines, pairCandidates, transfersSeam } from './match-transfers.js';
import type { Transaction } from './transaction.js';
import { TRANSFER_COMMAND } from './transfer-commands.js';

const CHEQUING = id<'Account'>('ac000000-0000-4000-8000-000000000001');
const SAVINGS = id<'Account'>('ac000000-0000-4000-8000-000000000002');
const OCTOBER = yearMonth('2026-10');
const NOVEMBER = yearMonth('2026-11');

/**
 * @param n - Tells the transaction from the others.
 * @param accountId - Its account.
 * @param day - Its date.
 * @param cents - Its amount.
 * @returns A transaction of one line.
 */
function transaction(n: number, accountId: Id<'Account'>, day: string, cents: number): Transaction {
  const base = inventedTransaction(n, accountId, localDate(day));
  const amount = money(cents);
  return { ...base, amount, lines: base.lines.map((line) => ({ ...line, amount })) };
}

/**
 * @param transactions - The transactions.
 * @returns A budget that holds them.
 */
function budgetOf(...transactions: readonly Transaction[]): BudgetModel {
  return {
    ...createBudget('Plan', fixedClock(localDate('2026-12-24')), SHIPPED_REGISTRY),
    transactions,
  };
}

/**
 * @param day - The row's date.
 * @param cents - Its amount.
 * @returns A row being imported into the savings account.
 */
function row(day: string, cents: number): SeamRow {
  return {
    accountId: SAVINGS,
    date: localDate(day),
    description: 'Moved in',
    amount: money(cents),
  };
}

/**
 * @param line - Its line in the file.
 * @param day - Its date.
 * @param description - Its description.
 * @returns A row of a file for the savings account that brings in the amount of one payment.
 */
function fileRow(line: number, day: string, description: string): TransactionRow {
  return {
    kind: STATEMENT_ROW_KIND.posted,
    line,
    raw: '',
    date: localDate(day),
    description,
    amount: money(5_000),
    balance: null,
    currency: null,
    merchantCategory: null,
  };
}

const sent = transaction(1, CHEQUING, '2026-10-30', -50_000);
const received = transaction(2, SAVINGS, '2026-11-02', 50_000);
const both = budgetOf(sent, received);

describe('findTransfers', () => {
  describe('twoOpenMonths', () => {
    it('findsThePairWithinTheHouseholdsWindow', () => {
      const [match, ...others] = findTransfers(both, []);
      expect(others).toEqual([]);
      expect(match).toMatchObject({
        from: { ref: { transactionId: sent.id, line: 0 } },
        to: { ref: { transactionId: received.id, line: 0 } },
        isBest: true,
        lockedMonth: null,
      });
      const { householdPreferences } = both;
      const narrow = {
        ...both,
        householdPreferences: { ...householdPreferences, transferWindowDays: 1 },
      };
      expect(findTransfers(narrow, [])).toEqual([]);
    });
  });

  describe('oneSideInALockedMonth', () => {
    it('namesTheMonth', () => {
      expect(findTransfers(both, [OCTOBER]).map((match) => match.lockedMonth)).toEqual([OCTOBER]);
      expect(findTransfers(both, [NOVEMBER]).map((match) => match.lockedMonth)).toEqual([NOVEMBER]);
    });
  });

  describe('bothSidesInLockedMonths', () => {
    it('isLeftOut', () => {
      expect(findTransfers(both, [OCTOBER, NOVEMBER])).toEqual([]);
    });
  });

  describe('aPairAlreadyConfirmedOrDismissed', () => {
    it('isLeftOut', () => {
      for (const kind of [TRANSFER_COMMAND.confirmPair, TRANSFER_COMMAND.dismissPair]) {
        const decided = run(both, {
          kind,
          id: id<'TransferDecision'>('dddddddd-0000-4000-8000-000000000001'),
          from: { transactionId: sent.id, line: 0 },
          to: { transactionId: received.id, line: 0 },
        });
        expect(findTransfers(decided, [])).toEqual([]);
      }
    });
  });
});

describe('pairCandidates', () => {
  describe('aLineWithSeveralOpposites', () => {
    it('listsThoseInOtherAccountsHoweverFarApartClosestFirst', () => {
      const far = transaction(3, SAVINGS, '2026-06-01', 50_000);
      const sameAccount = transaction(4, CHEQUING, '2026-10-30', 50_000);
      const almost = transaction(5, SAVINGS, '2026-10-30', 50_001);
      const model = budgetOf(sent, far, sameAccount, almost, received);
      const line = openLines(model).find((open) => open.ref.transactionId === sent.id);
      const candidates = line === undefined ? [] : pairCandidates(model, line);
      expect(candidates.map(({ ref }) => ref.transactionId)).toEqual([received.id, far.id]);
    });
  });
});

// Two payments out of chequing; savings already holds the first one's other side.
const paid = [
  transaction(3, CHEQUING, '2026-10-31', -5_000),
  transaction(4, CHEQUING, '2026-10-31', -5_000),
];
const kept = transaction(5, SAVINGS, '2026-11-01', 5_000);
const budget = budgetOf(...paid, kept);

/**
 * @param lockedMonths - The locked months.
 * @param others - Rows of the file besides the one the budget already has.
 * @returns The draft before and after that duplicate is kept.
 */
function keepDuplicate(lockedMonths: readonly YearMonth[], ...others: readonly TransactionRow[]) {
  const transfers = transfersSeam(budget, lockedMonths);
  const draft = unwrapResult(
    stageImport({
      account: { id: SAVINGS, provider: SIGNED_PROFILE.id, coveredThrough: null },
      profile: SIGNED_PROFILE,
      rows: [fileRow(1, '2026-11-01', kept.description), ...others],
      existing: budget.transactions,
      held: [],
      pendingMatchDays: DEFAULT_PENDING_DAYS,
      pendingClearDays: DEFAULT_PENDING_CLEAR_DAYS,
      importedOn: localDate('2026-12-31'),
      lockedMonths,
      thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
      seams: { ...NULL_SEAMS, transfers },
    }),
  );
  return { draft, after: includeRow(draft, 1, true, transfers), transfers };
}

describe('transfersSeam', () => {
  const held = budgetOf(sent);

  describe('aKeptDuplicate', () => {
    it('takesTheMatchFromARowFurtherAwayAndGivesItBackWhenSkipped', () => {
      const { draft, after, transfers } = keepDuplicate([], fileRow(2, '2026-11-03', 'Other'));
      const isMatched = (rows: readonly DraftRow[]): readonly boolean[] =>
        rows.map((row) => row.transferSuggestion !== null);
      expect(isMatched(draft.rows)).toEqual([false, true]);
      expect(isMatched(after.rows)).toEqual([true, false]);
      expect(includeRow(after, 1, false, transfers)).toEqual(draft);
    });
  });

  describe('aKeptDuplicateWhoseOtherSideIsInALockedMonth', () => {
    it('namesTheMonth', () => {
      const { draft, after } = keepDuplicate([OCTOBER]);
      expect(draft.rows[0]?.transferSuggestion).toBeNull();
      expect(after.rows[0]?.transferSuggestion?.lockedMonth).toBe(OCTOBER);
    });
  });

  describe('theOtherSideOfATransferInTheBudget', () => {
    it('isSuggestedAndTheBudgetIsUnchanged', () => {
      const seam = transfersSeam(held, []);
      const found = seam.suggestTransfers([row('2026-11-02', 1_200), row('2026-11-02', 50_000)]);
      expect(found).toEqual([
        null,
        {
          counterpart: { transactionId: sent.id, line: 0 },
          date: sent.date,
          lockedMonth: null,
        },
      ]);
      expect(held.transfers).toEqual([]);
    });
  });

  describe('theOtherSideInALockedMonth', () => {
    it('namesTheMonth', () => {
      const [found] = transfersSeam(held, [OCTOBER]).suggestTransfers([row('2026-11-02', 50_000)]);
      expect(found?.lockedMonth).toBe(OCTOBER);
    });
  });

  describe('twoRowsThatMatchOneLine', () => {
    it('suggestsItForTheCloserRowOnly', () => {
      const found = transfersSeam(held, []).suggestTransfers([
        row('2026-11-03', 50_000),
        row('2026-10-31', 50_000),
      ]);
      expect(found.map((suggestion) => suggestion?.counterpart.transactionId)).toEqual([
        undefined,
        sent.id,
      ]);
    });
  });

  describe('aLineThatPairsBetterInsideTheBudget', () => {
    it('isNotOfferedToARow', () => {
      const [found] = transfersSeam(both, []).suggestTransfers([row('2026-11-04', 50_000)]);
      expect(found).toBeNull();
    });
  });
});
