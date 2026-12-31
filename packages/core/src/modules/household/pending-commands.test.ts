// ------------------------------
// pending-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { transferBudget } from '#tests/support/transfer-budget.js';
import { contextWith } from '#tests/support/run-command.js';
import type { BudgetModel } from '../../budget/model.js';
import { applyCommand } from '../../commands/apply-command.js';
import { applyChangeSet, invertChangeSet, monthsStoppingUndo } from '../../commands/change-set.js';
import type { Command } from '../../commands/command.js';
import { FAILURE } from '../../commands/failure.js';
import { id } from '../../domain/id.js';
import { addMonths, firstDayOf, localDate, yearMonthOf } from '../../domain/local-date.js';
import { money, sumMoney } from '../../domain/money.js';
import { SHIPPED_REGISTRY } from '../../startup.js';
import { unwrapResult } from '../../support/result.js';
import {
  PENDING_COMMAND,
  PENDING_FAILURE,
  type PendingReplacement,
  type PendingSettlement,
} from './pending-commands.js';
import { lineByHand, lineByRule, type Transaction, type TransactionLine } from './transaction.js';
import { TRANSACTION_COMMAND } from './transaction-commands.js';
import { TRANSFER_COMMAND } from './transfer-commands.js';
import { TRANSFER_DECISION } from './transfer-decision.js';

const IMPORTED_ON = localDate('2026-12-31');
const CATEGORY = id<'Category'>('cccccccc-0000-4000-8000-0000000000c1');
const RULE = id<'Rule'>('ffffffff-0000-4000-8000-0000000000f1');
const DECISION = id<'TransferDecision'>('dddddddd-0000-4000-8000-0000000000d1');

const base = transferBudget();
const pair = pairOf(base);

/**
 * Find two transactions that are opposite sides of one transfer.
 * @param model - The budget.
 * @returns The side the money left and the side it reached.
 * @throws {Error} When there is none, which is a mistake in the test.
 */
function pairOf(model: BudgetModel): readonly [Transaction, Transaction] {
  for (const from of model.transactions) {
    const to = model.transactions.find(
      (other) => other.accountId !== from.accountId && other.amount + from.amount === 0,
    );
    if (from.amount < 0 && to !== undefined) {
      return [from, to];
    }
  }
  throw new Error('No pair');
}

const [sent, received] = pair;

/**
 * Make the sending side pending, with other fields if asked.
 * @param changes - Fields to change.
 * @returns The budget.
 */
function withPending(changes: Partial<Transaction> = {}): BudgetModel {
  return {
    ...base,
    transfers: [],
    transactions: base.transactions.map((held) =>
      held === sent ? { ...held, pending: true, ...changes } : held,
    ),
  };
}

const paired = unwrapResult(
  applyCommand(
    withPending(),
    {
      kind: TRANSFER_COMMAND.confirmPair,
      id: DECISION,
      from: { transactionId: sent.id, line: 0 },
      to: { transactionId: received.id, line: 0 },
    },
    contextWith(),
  ),
).model;

/**
 * Build the import that replaces the pending transaction.
 * @param changes - What the row says differently.
 * @returns The command.
 */
function replace(changes: Partial<PendingReplacement> = {}, accountId = sent.accountId): Command {
  return {
    kind: TRANSACTION_COMMAND.confirmImport,
    accountId,
    providerId: 'td',
    transactions: [],
    importedOn: IMPORTED_ON,
    relisted: [],
    cleared: [],
    replacements: [
      {
        id: sent.id,
        date: sent.date,
        description: sent.description,
        merchantCategory: sent.merchantCategory,
        amount: sent.amount,
        source: { fileHash: 'b'.repeat(64), line: 9, raw: 'later' },
        pending: false,
        suspicious: [],
        category: null,
        ...changes,
      },
    ],
    knownBalances: [],
  };
}

/**
 * Run a command and find the pending transaction afterwards.
 * @param model - The budget.
 * @param command - The command.
 * @returns The new model, the change set and the transaction.
 */
function after(model: BudgetModel, command: Command) {
  const outcome = unwrapResult(applyCommand(model, command, contextWith()));
  return { ...outcome, settled: outcome.model.transactions.find((held) => held.id === sent.id) };
}

/**
 * @param model - The budget before.
 * @param command - A command.
 * @returns The budget after the command and its undo.
 */
function undone(model: BudgetModel, command: Command): BudgetModel {
  const { model: changed, changeSet } = after(model, command);
  return applyChangeSet(changed, invertChangeSet(changeSet), SHIPPED_REGISTRY);
}

describe('replacingAPendingTransaction', () => {
  describe('aRowWithTheSameAmount', () => {
    it('keepsWhatThePersonDecidedAndTakesWhatTheBankSays', () => {
      const lines = [lineByHand(sent.amount, CATEGORY)];
      const fraud = { note: 'Not mine' };
      const note = 'Ask about this';
      const { settled, model } = after(
        withPending({ lines, fraud, note, merchantCategory: 'Fuel' }),
        replace({ description: 'Posted', merchantCategory: 'Travel' }),
      );
      const said = { pending: false, description: 'Posted', merchantCategory: 'Travel' };
      expect(settled).toMatchObject({ ...said, lines, fraud, note });
      expect(model.transactions).toHaveLength(base.transactions.length);
    });

    it('takesTheRowsRuleOnlyWhenItHasNoCategory', () => {
      const category = { ruleId: RULE, categoryId: CATEGORY };
      const linesAfter = (line: TransactionLine) =>
        after(withPending({ lines: [line] }), replace({ category })).settled?.lines;
      expect(linesAfter(lineByRule(sent.amount, null))).toEqual([
        lineByRule(sent.amount, category),
      ]);
      const chosen = lineByHand(
        sent.amount,
        id<'Category'>('cccccccc-0000-4000-8000-0000000000c2'),
      );
      expect(linesAfter(chosen)).toEqual([chosen]);
    });

    it('keepsItsTransfer', () => {
      expect(after(paired, replace()).model.transfers).toEqual(paired.transfers);
    });
  });

  describe('aRowWithAnotherAmount', () => {
    const amount = money(sent.amount - 500);

    it('unpairsATransferThatNoLongerCancelsOut', () => {
      expect(after(paired, replace({ amount })).model.transfers).toEqual([]);
      expect(undone(paired, replace({ amount })).transfers).toEqual(paired.transfers);
    });

    it('keepsASplitWithTheDifferenceOnItsLargestLine', () => {
      const small = lineByHand(money(-1), null);
      const large = { ...small, amount: money(sent.amount + 1) };
      const { settled } = after(withPending({ lines: [small, large] }), replace({ amount }));
      expect(settled?.lines).toEqual([small, { ...large, amount: money(large.amount - 500) }]);
    });

    it('becomesOneLineWhenTheSplitNoLongerFits', () => {
      const half = Math.trunc(sent.amount / 2);
      const line = lineByHand(money(half), null);
      const lines = [line, { ...line, amount: money(sent.amount - half) }];
      const { settled } = after(withPending({ lines }), replace({ amount: money(-1) }));
      expect(settled?.lines.map((held) => held.amount)).toEqual([-1]);
    });

    it('keepsADismissedFlagOnlyForReasonsAlreadyDismissed', () => {
      const flagged = withPending({ suspicious: { codes: ['repeatedCharges'], dismissed: true } });
      const flagAfter = (codes: PendingReplacement['suspicious']) =>
        after(flagged, replace({ amount, suspicious: codes })).settled?.suspicious?.dismissed;
      expect(flagAfter(['repeatedCharges'])).toBe(true);
      expect(flagAfter(['repeatedCharges', 'aboveMerchantNorm'])).toBe(false);
    });
  });

  describe('aRowInAnotherMonth', () => {
    const month = yearMonthOf(sent.date);
    const next = addMonths(month, 1);
    const move = replace({ date: firstDayOf(next) });

    it('belongsToBothMonths', () => {
      const { changeSet } = after(withPending(), move);
      expect(changeSet.touchedMonths).toEqual([month, next]);
      expect(monthsStoppingUndo(changeSet, [month])).toEqual([month]);
    });

    it('isRefusedWhenEitherIsLocked', () => {
      for (const locked of [month, next]) {
        expect(applyCommand(withPending(), move, contextWith([locked]))).toMatchObject({
          ok: false,
          error: { code: FAILURE.monthLocked },
        });
      }
    });
  });

  describe('aTransactionThatIsNotPending', () => {
    it('isRefused', () => {
      expect(applyCommand(base, replace(), contextWith())).toMatchObject({
        ok: false,
        error: { code: PENDING_FAILURE.notPending },
      });
    });
  });

  describe('oneOfAnotherAccount', () => {
    it('isRefused', () => {
      const command = replace({}, received.accountId);
      expect(applyCommand(withPending(), command, contextWith())).toMatchObject({
        ok: false,
        error: { code: PENDING_FAILURE.notPending },
      });
    });
  });

  describe('anyNewAmountAndSplit', () => {
    it('keepsTheLinesSummingToTheAmountAndUndoRestoresTheModel', () => {
      const cents = fc.integer({ min: 1, max: 1_000_000 }).map((value) => money(-value));
      fc.assert(
        fc.property(fc.array(cents, { minLength: 1, maxLength: 5 }), cents, (split, amount) => {
          const lines = split.map((part) => lineByHand(part, null));
          const model = {
            ...withPending({ lines, amount: sumMoney(split) }),
            transfers: paired.transfers,
          };
          const { settled } = after(model, replace({ amount }));
          expect(sumMoney(settled?.lines.map((line) => line.amount) ?? [])).toBe(amount);
          expect(settled?.lines.every((line) => line.amount < 0)).toBe(true);
          expect(undone(model, replace({ amount }))).toEqual(model);
        }),
      );
    });
  });
});

describe('anImportThatStillListsOrClearsPendingOnes', () => {
  const others = base.transactions.filter(
    (held) => held.accountId === sent.accountId && held.id !== sent.id,
  );
  const [second, third] = others;
  if (second === undefined || third === undefined) {
    throw new Error('The budget has too few transactions');
  }
  const targets = [sent.id, second.id, third.id];
  const model = {
    ...paired,
    transactions: paired.transactions.map((held) =>
      targets.includes(held.id) ? { ...held, pending: true } : held,
    ),
  };
  const importWith = (
    changes: Partial<Pick<PendingSettlement, 'relisted' | 'cleared' | 'replacements'>>,
  ): Command => ({
    kind: TRANSACTION_COMMAND.confirmImport,
    accountId: sent.accountId,
    providerId: 'td',
    transactions: [],
    importedOn: IMPORTED_ON,
    replacements: [],
    relisted: [],
    cleared: [],
    knownBalances: [],
    ...changes,
  });

  describe('severalCleared', () => {
    const clear = importWith({ cleared: [second.id, sent.id, third.id] });

    it('goWithTheTransfersThatNameThem', () => {
      const cleared = after(model, clear).model;
      expect(cleared.transactions.filter((held) => targets.includes(held.id))).toEqual([]);
      expect(cleared.transfers).toEqual([]);
    });

    it('comeBackInTheirPlacesOnUndo', () => {
      expect(undone(model, clear)).toEqual(model);
    });

    it('areRefusedWhenOneIsInALockedMonth', () => {
      expect(applyCommand(model, clear, contextWith([yearMonthOf(third.date)]))).toMatchObject({
        ok: false,
        error: { code: FAILURE.monthLocked },
      });
    });
  });

  describe('oneStillListed', () => {
    it('onlyMovesItsDateOn', () => {
      const { settled, model: moved } = after(model, importWith({ relisted: [sent.id] }));
      expect(settled).toEqual({ ...sent, pending: true, pendingSeenOn: IMPORTED_ON });
      expect(moved.transfers).toEqual(model.transfers);
    });
  });

  describe('oneNamedTwice', () => {
    it('isRefused', () => {
      expect(
        applyCommand(model, importWith({ relisted: [sent.id], cleared: [sent.id] }), contextWith()),
      ).toMatchObject({ ok: false, error: { code: PENDING_FAILURE.notPending } });
    });
  });
});

describe('replacingWithARowThatIsStillPending', () => {
  describe('theLaterVersion', () => {
    it('wasLastListedByThisImport', () => {
      const { settled } = after(withPending(), replace({ pending: true }));
      expect(settled?.pendingSeenOn).toBe(IMPORTED_ON);
      expect(after(withPending(), replace()).settled?.pendingSeenOn).toBeNull();
    });
  });
});

describe('removePending', () => {
  const remove: Command = { kind: PENDING_COMMAND.removePending, id: sent.id };

  describe('aPairedPendingTransaction', () => {
    it('goesWithItsTransferAndUndoRestoresBoth', () => {
      const { model, settled } = after(paired, remove);
      expect(settled).toBeUndefined();
      expect(model.transfers).toEqual([]);
      expect(undone(paired, remove)).toEqual(paired);
    });
  });

  describe('severalDecisionsAboutIt', () => {
    it('comeBackInTheirOrder', () => {
      const [confirmed] = paired.transfers;
      const from = { transactionId: sent.id, line: 0 };
      const dismissed = [2, 3, 4].map((number) => ({
        id: id<'TransferDecision'>(`dddddddd-0000-4000-8000-0000000000d${String(number)}`),
        kind: TRANSFER_DECISION.dismissed,
        from: number === 3 ? { transactionId: received.id, line: 0 } : from,
        to: { transactionId: received.id, line: 0 },
      }));
      const model = {
        ...paired,
        transfers: [...dismissed, ...(confirmed === undefined ? [] : [confirmed])],
      };
      expect(after(model, remove).model.transfers).toEqual([dismissed[1]]);
      expect(undone(model, remove)).toEqual(model);
    });
  });

  describe('aLockedMonth', () => {
    it('isRefused', () => {
      const locked = contextWith([yearMonthOf(sent.date)]);
      expect(applyCommand(withPending(), remove, locked)).toMatchObject({
        ok: false,
        error: { code: FAILURE.monthLocked },
      });
    });
  });

  describe('aPostedTransaction', () => {
    it('isRefused', () => {
      expect(applyCommand(base, remove, contextWith())).toMatchObject({
        ok: false,
        error: { code: PENDING_FAILURE.notPending },
      });
    });
  });
});

describe('keepPending', () => {
  const keep: Command = { kind: PENDING_COMMAND.keepPending, id: sent.id };

  describe('aPendingTransaction', () => {
    it('becomesPostedAndNothingElseChanges', () => {
      expect(after(withPending(), keep).settled).toEqual(sent);
      expect(undone(withPending(), keep)).toEqual(withPending());
    });
  });

  describe('aPostedTransaction', () => {
    it('isRefused', () => {
      expect(applyCommand(base, keep, contextWith())).toMatchObject({
        ok: false,
        error: { code: PENDING_FAILURE.notPending },
      });
    });
  });
});
