// ------------------------------
// pending-transactions.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { run } from '#tests/support/run-command.js';
import { TRANSFER_ACCOUNT, transferBudget } from '#tests/support/transfer-budget.js';
import type { BudgetModel } from '../../budget/model.js';
import { COMMAND_KIND } from '../../commands/command-kind.js';
import { id } from '../../domain/id.js';
import { localDate, yearMonth } from '../../domain/local-date.js';
import { money } from '../../domain/money.js';
import { accountActivity, currentBalance } from './account-balance.js';
import { matchPending } from './import/pending-match.js';
import { PENDING_COMMAND } from './pending-commands.js';
import { heldPending, isUnresolvedAt, pendingTransactions } from './pending-transactions.js';
import { lineByHand, type Transaction } from './transaction.js';
import { TRANSFER_DECISION } from './transfer-decision.js';

const ACCOUNT = TRANSFER_ACCOUNT.chequing.id;
const NOVEMBER = yearMonth('2026-11');
const DECEMBER = yearMonth('2026-12');
const hold = { ...inventedTransaction(1, ACCOUNT, localDate('2026-11-28')), pending: true };
const late = { ...inventedTransaction(2, ACCOUNT, localDate('2026-11-20')), pending: true };
const posted = inventedTransaction(3, ACCOUNT, localDate('2026-12-05'));
const other = inventedTransaction(4, TRANSFER_ACCOUNT.savings.id, localDate('2026-12-01'));
const model: BudgetModel = { ...transferBudget(), transactions: [hold, late, posted, other] };

describe('isUnresolvedAt', () => {
  describe('theEdgeOfTheWaitingTime', () => {
    it('isReachedOnlyPastTheLastDay', () => {
      const date = localDate('2026-11-28');
      expect(isUnresolvedAt(date, localDate('2026-12-08'), 10)).toBe(false);
      expect(isUnresolvedAt(date, localDate('2026-12-09'), 10)).toBe(true);
    });
  });

  describe('noPostedData', () => {
    it('isNever', () => {
      expect(isUnresolvedAt(localDate('2026-11-28'), null, 0)).toBe(false);
    });
  });
});

describe('pendingTransactions', () => {
  describe('anAccountWithSome', () => {
    it('listsThemByDateWithTheOverdueOnesMarked', () => {
      expect(
        pendingTransactions(model, ACCOUNT).map(({ transaction, isUnresolved }) => [
          transaction.id,
          isUnresolved,
        ]),
      ).toEqual([
        [late.id, true],
        [hold.id, false],
      ]);
    });
  });
});

describe('heldPending', () => {
  describe('aTransactionWithNoCategory', () => {
    it('isMatchedAsHavingNoneToKeep', () => {
      const chosen = [
        lineByHand(hold.amount, id<'Category'>('cccccccc-0000-4000-8000-0000000000c1')),
      ];
      const matchOf = (transaction: Transaction) => {
        const held = heldPending({ ...model, transactions: [transaction] }, ACCOUNT, []);
        return matchPending([{ ...transaction, line: 2 }], held, 0).get(2)?.isUncategorized;
      };
      expect(matchOf(hold)).toBe(true);
      expect(matchOf({ ...hold, lines: chosen })).toBe(false);
    });
  });

  describe('aTransferWithItsOtherSideInALockedMonth', () => {
    it('namesThatMonthOnEitherSide', () => {
      const decision = {
        id: id<'TransferDecision'>('dddddddd-0000-4000-8000-0000000000d1'),
        kind: TRANSFER_DECISION.confirmed,
        from: { transactionId: hold.id, line: 0 },
        to: { transactionId: other.id, line: 0 },
      };
      const paired = { ...model, transfers: [decision] };
      const locks = (month: typeof NOVEMBER) =>
        heldPending(paired, ACCOUNT, [month]).map((row) => [row.lockedMonth, row.pairLockedMonth]);
      expect(locks(DECEMBER)).toEqual([
        [null, DECEMBER],
        [null, null],
      ]);
      expect(locks(NOVEMBER)).toEqual([
        [NOVEMBER, null],
        [NOVEMBER, null],
      ]);
    });
  });
});

describe('heldPendingWithADismissedPair', () => {
  describe('itsOtherSideInALockedMonth', () => {
    it('locksItsRemovalAndTheAmountOfALineThatMayGo', () => {
      const lockOf = (line: number) => {
        const decision = {
          id: id<'TransferDecision'>('dddddddd-0000-4000-8000-0000000000d1'),
          kind: TRANSFER_DECISION.dismissed,
          from: { transactionId: hold.id, line },
          to: { transactionId: other.id, line: 0 },
        };
        const [held] = heldPending({ ...model, transfers: [decision] }, ACCOUNT, [DECEMBER]);
        return [held?.pairLockedMonth, held?.decisionLockedMonth];
      };
      expect(lockOf(0)).toEqual([null, DECEMBER]);
      expect(lockOf(1)).toEqual([DECEMBER, DECEMBER]);
    });
  });
});

describe('keepingTheOnlyTransaction', () => {
  describe('anUndatedStartingBalance', () => {
    it('isDatedSoTheBalanceStaysKnown', () => {
      const started = run(
        { ...transferBudget(), transactions: [hold] },
        { kind: COMMAND_KIND.setStartingBalance, id: ACCOUNT, entered: money(10_000) },
      );
      const kept = run(started, { kind: PENDING_COMMAND.keepPending, id: hold.id });
      const account = kept.accounts.find((candidate) => candidate.id === ACCOUNT);
      expect(account?.startingBalance?.on).toBe('2026-11-27');
      expect(account && currentBalance(account, accountActivity(kept, ACCOUNT))).toMatchObject({
        amount: 10_000 + hold.amount,
      });
    });
  });
});
