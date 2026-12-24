// ------------------------------
// transaction-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { createBudget, type BudgetModel } from '../../budget/model.js';
import { applyCommand } from '../../commands/apply-command.js';
import { TRANSACTION_COMMAND, TRANSACTION_FAILURE } from './transaction-commands.js';
import { applyChangeSet, invertChangeSet } from '../../commands/change-set.js';
import {
  COMMAND_KIND,
  type Command,
  type CommandContext,
  type CommandFailure,
} from '../../commands/command.js';
import { FAILURE } from '../../commands/failure.js';
import { fixedClock } from '../../domain/clock.js';
import { id } from '../../domain/id.js';
import { localDate, yearMonth, type YearMonth } from '../../domain/local-date.js';
import { SHIPPED_REGISTRY } from '../../file/module-registry.js';
import { unwrapResult } from '../../support/result.js';
import { SUSPICIOUS_CODE } from './import/suspicious-checks.js';

const ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-000000000001');
const MISSING_ID = id<'Transaction'>('00000000-0000-4000-8000-0000000000ff');
const NOVEMBER = yearMonth('2026-11');
const NOTE = 'Card was stolen';
const flagged = {
  ...inventedTransaction(0, ACCOUNT_ID),
  suspicious: { codes: [SUSPICIOUS_CODE.newMerchantLarge], dismissed: false },
};
const plain = inventedTransaction(1, ACCOUNT_ID);
const model: BudgetModel = {
  ...unwrapResult(
    applyCommand(
      createBudget('Household 2027', fixedClock(localDate('2026-11-01'))),
      { kind: COMMAND_KIND.addAccount, id: ACCOUNT_ID, name: 'Everyday', type: 'chequing' },
      contextWith(),
    ),
  ).model,
  transactions: [flagged, plain],
};

/**
 * @param lockedMonths - The months that are locked.
 * @returns A command context with those locks.
 */
function contextWith(lockedMonths: readonly YearMonth[] = []): CommandContext {
  return {
    lockedMonths,
    modulesReferencing: () => [],
    registry: SHIPPED_REGISTRY,
  };
}

/**
 * @param command - A command that must be refused.
 * @param lockedMonths - The months that are locked.
 * @returns The refusal.
 */
function refusal(command: Command, lockedMonths: readonly YearMonth[] = []): CommandFailure | null {
  const result = applyCommand(model, command, contextWith(lockedMonths));
  return result.ok ? null : result.error;
}

describe('applyCommand', () => {
  describe('dismissSuspicious', () => {
    it('marksTheFlagDismissed', () => {
      const outcome = unwrapResult(
        applyCommand(
          model,
          { kind: TRANSACTION_COMMAND.dismissSuspicious, id: flagged.id },
          contextWith(),
        ),
      );
      expect(outcome.model.transactions[0]?.suspicious).toEqual({
        codes: flagged.suspicious.codes,
        dismissed: true,
      });
    });

    it('refusesATransactionWithNoFlag', () => {
      expect(refusal({ kind: TRANSACTION_COMMAND.dismissSuspicious, id: plain.id })).toEqual({
        code: TRANSACTION_FAILURE.notSuspicious,
      });
    });

    it('refusesAFlagAlreadyDismissed', () => {
      const dismissed = unwrapResult(
        applyCommand(
          model,
          { kind: TRANSACTION_COMMAND.dismissSuspicious, id: flagged.id },
          contextWith(),
        ),
      ).model;
      const result = applyCommand(
        dismissed,
        { kind: TRANSACTION_COMMAND.dismissSuspicious, id: flagged.id },
        contextWith(),
      );
      expect(!result.ok && result.error).toEqual({ code: TRANSACTION_FAILURE.notSuspicious });
    });

    it('refusesAnUnknownTransaction', () => {
      expect(refusal({ kind: TRANSACTION_COMMAND.dismissSuspicious, id: MISSING_ID })).toEqual({
        code: TRANSACTION_FAILURE.unknownTransaction,
      });
    });
  });

  describe('confirmFraud', () => {
    it('recordsTheFraudWithItsNote', () => {
      const outcome = unwrapResult(
        applyCommand(
          model,
          { kind: TRANSACTION_COMMAND.confirmFraud, id: plain.id, note: `  ${NOTE} ` },
          contextWith(),
        ),
      );
      expect(outcome.model.transactions[1]?.fraud).toEqual({ note: NOTE });
    });

    it('isUndoneExactly', () => {
      const outcome = unwrapResult(
        applyCommand(
          model,
          { kind: TRANSACTION_COMMAND.confirmFraud, id: plain.id, note: NOTE },
          contextWith(),
        ),
      );
      expect(applyChangeSet(outcome.model, invertChangeSet(outcome.changeSet))).toEqual(model);
    });

    it('refusesAnEmptyNote', () => {
      expect(refusal({ kind: TRANSACTION_COMMAND.confirmFraud, id: plain.id, note: '  ' })).toEqual(
        {
          code: TRANSACTION_FAILURE.noteEmpty,
        },
      );
    });

    it('refusesATransactionAlreadyMarked', () => {
      const marked = { ...model, transactions: [{ ...plain, fraud: { note: NOTE } }] };
      const result = applyCommand(
        marked,
        { kind: TRANSACTION_COMMAND.confirmFraud, id: plain.id, note: NOTE },
        contextWith(),
      );
      expect(!result.ok && result.error).toEqual({ code: TRANSACTION_FAILURE.alreadyFraud });
    });

    it('refusesATransactionInALockedMonth', () => {
      expect(
        refusal({ kind: TRANSACTION_COMMAND.confirmFraud, id: plain.id, note: NOTE }, [NOVEMBER]),
      ).toEqual({ code: FAILURE.monthLocked, months: [NOVEMBER] });
    });

    it('refusesAnUnknownTransaction', () => {
      expect(
        refusal({ kind: TRANSACTION_COMMAND.confirmFraud, id: MISSING_ID, note: NOTE }),
      ).toEqual({
        code: TRANSACTION_FAILURE.unknownTransaction,
      });
    });
  });
});
