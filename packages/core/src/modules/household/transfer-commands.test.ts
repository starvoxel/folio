// ------------------------------
// transfer-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  CLASSIFIED_HOUSEHOLD,
  householdTransaction,
  type HouseholdEntry,
} from '#tests/support/classified-household.js';
import { contextWith, refusal, run } from '#tests/support/run-command.js';
import type { BudgetModel } from '../../budget/model.js';
import { applyCommand } from '../../commands/apply-command.js';
import {
  applyChangeSet,
  invertChangeSet,
  monthsStoppingUndo,
  withoutMonths,
} from '../../commands/change-set.js';
import type { Command } from '../../commands/command.js';
import { FAILURE } from '../../commands/failure.js';
import { id, type Id } from '../../domain/id.js';
import { localDate, yearMonth } from '../../domain/local-date.js';
import { unwrapResult } from '../../support/result.js';
import { classifyMonth, TREATMENT, type Treatment } from './classify.js';
import { suggestPairs, undecidedLines } from './suggest-pairs.js';
import { lineKey, type LineRef } from './transaction.js';
import { transferAnswers } from './transfer-answers.js';
import { TRANSFER_COMMAND, TRANSFER_FAILURE } from './transfer-commands.js';
import { decidedBy, TRANSFER_DESTINATION, type TransferDestination } from './transfer-decision.js';
import { SHIPPED_REGISTRY } from '../../startup.js';

const OCTOBER = yearMonth('2026-10');
const NOVEMBER = yearMonth('2026-11');
const ENTRY_ID = id<'Entry'>('e7000000-0000-4000-8000-000000000001');
const WINDOW_DAYS = 5;

const decisionId = (n: number): Id<'TransferDecision'> =>
  id<'TransferDecision'>(`de000000-0000-4000-8000-${String(n).padStart(12, '0')}`);
const lineOf = (name: HouseholdEntry): LineRef => ({
  transactionId: householdTransaction(name).id,
  line: 0,
});
const confirm = (from: HouseholdEntry, to: HouseholdEntry, n = 1): Command => ({
  kind: TRANSFER_COMMAND.confirmPair,
  id: decisionId(n),
  from: lineOf(from),
  to: lineOf(to),
});
const dismiss = (from: HouseholdEntry, to: HouseholdEntry, n = 1): Command => ({
  kind: TRANSFER_COMMAND.dismissPair,
  id: decisionId(n),
  from: lineOf(from),
  to: lineOf(to),
});
const markOut = (from: HouseholdEntry, destination: TransferDestination, n = 1): Command => ({
  kind: TRANSFER_COMMAND.markTransferOut,
  id: decisionId(n),
  from: lineOf(from),
  destination,
});
const toSavings: TransferDestination = { kind: TRANSFER_DESTINATION.savings };
const household = CLASSIFIED_HOUSEHOLD;
const acrossMonths: BudgetModel = {
  ...household,
  transactions: household.transactions.map((row) =>
    row.id === householdTransaction('cardPaymentOut').id
      ? { ...row, date: localDate('2026-10-31') }
      : row,
  ),
};
const paired = run(household, confirm('cardPaymentOut', 'cardPaymentIn'));

/**
 * @param model - The model.
 * @param name - A transaction of the answer sheet.
 * @returns How its first line counts, from the model's own decisions.
 */
function treatmentOf(model: BudgetModel, name: HouseholdEntry): Treatment | undefined {
  return classifyMonth(model, NOVEMBER, transferAnswers(model).transferOf).find(
    (line) => lineKey(line.ref) === lineKey(lineOf(name)),
  )?.treatment;
}

/**
 * @param model - The model.
 * @param name - A transaction of the answer sheet.
 * @returns True when its first line is in a suggestion.
 */
function isSuggested(model: BudgetModel, name: HouseholdEntry): boolean {
  const { isDecided, isDismissed } = transferAnswers(model);
  return suggestPairs({
    lines: undecidedLines(model, isDecided),
    windowDays: WINDOW_DAYS,
    isDismissed: (from, to) => isDismissed(from.ref, to.ref),
  }).some(({ from, to }) => [from, to].some((line) => lineKey(line.ref) === lineKey(lineOf(name))));
}

describe('confirmPair', () => {
  describe('equalAndOppositeLinesOnTwoAccounts', () => {
    it('makesBothNeutralAndStopsSuggestingThem', () => {
      expect(isSuggested(household, 'cardPaymentOut')).toBe(true);
      expect(treatmentOf(household, 'cardPaymentOut')).toEqual({
        kind: TREATMENT.spending,
        categoryId: null,
      });
      for (const side of ['cardPaymentOut', 'cardPaymentIn'] as const) {
        expect(treatmentOf(paired, side)).toEqual({ kind: TREATMENT.neutralTransfer });
        expect(isSuggested(paired, side)).toBe(false);
      }
    });

    it('takesTheSettingOfAnExcludedAccount', () => {
      const model = run(household, confirm('toSavings', 'intoSavings'));
      expect(treatmentOf(model, 'toSavings')).toEqual({ kind: TREATMENT.savings });
    });
  });

  describe('aPairThatWasDismissed', () => {
    it('replacesTheDismissalAndUndoBringsItBack', () => {
      const dismissed = run(household, dismiss('cardPaymentOut', 'cardPaymentIn'));
      const result = unwrapResult(
        applyCommand(dismissed, confirm('cardPaymentOut', 'cardPaymentIn', 2), contextWith()),
      );
      expect(result.model.transfers.map((decision) => decision.id)).toEqual([decisionId(2)]);
      expect(
        applyChangeSet(result.model, invertChangeSet(result.changeSet), SHIPPED_REGISTRY),
      ).toEqual(dismissed);
    });
  });

  describe('linesThatCannotBeOneTransfer', () => {
    it('areRefusedWithTheReason', () => {
      const reasons: readonly (readonly [Command, string])[] = [
        [confirm('shopping', 'refund'), TRANSFER_FAILURE.sameAccount],
        [confirm('cardPaymentOut', 'intoSavings'), TRANSFER_FAILURE.notOpposite],
        [confirm('cardPaymentIn', 'cardPaymentOut'), TRANSFER_FAILURE.notOpposite],
        [confirm('fraudThatIsAlsoPaired', 'cardPaymentIn'), TRANSFER_FAILURE.fraudLine],
      ];
      for (const [command, code] of reasons) {
        expect(refusal(household, command)).toEqual({ code });
      }
    });

    it('areRefusedWhenALineIsNotInTheFile', () => {
      const command: Command = {
        kind: TRANSFER_COMMAND.confirmPair,
        id: decisionId(1),
        from: { ...lineOf('cardPaymentOut'), line: 1 },
        to: lineOf('cardPaymentIn'),
      };
      expect(refusal(household, command)).toEqual({ code: TRANSFER_FAILURE.unknownLine });
    });

    it('areRefusedWhenOneIsAlreadyDecided', () => {
      expect(refusal(paired, confirm('cardPaymentOut', 'cardPaymentIn', 2))).toEqual({
        code: TRANSFER_FAILURE.alreadyDecided,
      });
      expect(refusal(paired, confirm('toSavings', 'intoSavings'))).toEqual({
        code: FAILURE.duplicateId,
      });
    });
  });

  describe('aPairAcrossALockedAndAnOpenMonth', () => {
    it('isRefusedNamingTheLockedMonth', () => {
      const command = confirm('cardPaymentOut', 'cardPaymentIn');
      expect(refusal(acrossMonths, command, contextWith([OCTOBER]))).toEqual({
        code: FAILURE.monthLocked,
        months: [OCTOBER],
      });
    });
  });
});

describe('dismissPair', () => {
  describe('aSuggestion', () => {
    it('isNotSuggestedAgainAndChangesNoTreatment', () => {
      const model = run(household, dismiss('cardPaymentOut', 'cardPaymentIn'));
      expect(isSuggested(model, 'cardPaymentOut')).toBe(false);
      expect(treatmentOf(model, 'cardPaymentOut')).toEqual(
        treatmentOf(household, 'cardPaymentOut'),
      );
    });

    it('isRefusedTheSecondTime', () => {
      const model = run(household, dismiss('cardPaymentOut', 'cardPaymentIn'));
      expect(refusal(model, dismiss('cardPaymentOut', 'cardPaymentIn', 2))).toEqual({
        code: TRANSFER_FAILURE.alreadyDismissed,
      });
    });
  });
});

describe('unpair', () => {
  describe('aConfirmedPair', () => {
    it('isSuggestedAgain', () => {
      const model = run(paired, { kind: TRANSFER_COMMAND.unpair, id: decisionId(1) });
      expect(model).toEqual(household);
      expect(isSuggested(model, 'cardPaymentOut')).toBe(true);
    });

    it('isRefusedWhileEitherMonthIsLocked', () => {
      const model = run(acrossMonths, confirm('cardPaymentOut', 'cardPaymentIn'));
      const command: Command = { kind: TRANSFER_COMMAND.unpair, id: decisionId(1) };
      for (const month of [OCTOBER, NOVEMBER]) {
        expect(refusal(model, command, contextWith([month]))).toEqual({
          code: FAILURE.monthLocked,
          months: [month],
        });
      }
    });
  });

  describe('anotherPairInAnOpenMonth', () => {
    it('leavesALockedPairAlone', () => {
      const both = run(
        run(acrossMonths, confirm('cardPaymentOut', 'cardPaymentIn')),
        confirm('toSavings', 'intoSavings', 2),
      );
      const command: Command = { kind: TRANSFER_COMMAND.unpair, id: decisionId(2) };
      const model = run(both, command, contextWith([OCTOBER]));
      expect(model.transfers.map((decision) => decision.id)).toEqual([decisionId(1)]);
    });
  });

  describe('anythingThatIsNotAConfirmedPair', () => {
    it('isRefused', () => {
      const marked = run(household, markOut('shopping', toSavings));
      expect(refusal(marked, { kind: TRANSFER_COMMAND.unpair, id: decisionId(1) })).toEqual({
        code: TRANSFER_FAILURE.unknownTransfer,
      });
    });
  });
});

describe('markTransferOut', () => {
  describe('moneyOutWithNoTrackedDestination', () => {
    it('countsAsMarkedWithNoPair', () => {
      const saved = run(household, markOut('toSavings', toSavings));
      expect(treatmentOf(saved, 'toSavings')).toEqual({ kind: TREATMENT.savings });
      expect(isSuggested(saved, 'toSavings')).toBe(false);
      const spent = run(
        household,
        markOut('mortgagePayment', { kind: TRANSFER_DESTINATION.spending }),
      );
      expect(treatmentOf(spent, 'mortgagePayment')?.kind).toBe(TREATMENT.spending);
    });

    it('isSavingsIntoAnInvestment', () => {
      const destination = { kind: TRANSFER_DESTINATION.investment, entryId: ENTRY_ID };
      const model = run(household, markOut('toSavings', destination));
      expect(treatmentOf(model, 'toSavings')).toEqual({ kind: TREATMENT.savings });
    });
  });

  describe('moneyIn', () => {
    it('isRefused', () => {
      expect(refusal(household, markOut('refund', toSavings))).toEqual({
        code: TRANSFER_FAILURE.notMoneyOut,
      });
    });
  });
});

describe('unmarkTransferOut', () => {
  describe('aMarkedLine', () => {
    it('countsAsItDidBefore', () => {
      const marked = run(household, markOut('toSavings', toSavings));
      expect(run(marked, { kind: TRANSFER_COMMAND.unmarkTransferOut, id: decisionId(1) })).toEqual(
        household,
      );
    });
  });

  describe('aPair', () => {
    it('isRefused', () => {
      expect(
        refusal(paired, { kind: TRANSFER_COMMAND.unmarkTransferOut, id: decisionId(1) }),
      ).toEqual({ code: TRANSFER_FAILURE.unknownTransfer });
    });
  });
});

describe('monthsStoppingUndo', () => {
  const { changeSet } = unwrapResult(
    applyCommand(acrossMonths, confirm('cardPaymentOut', 'cardPaymentIn'), contextWith()),
  );

  describe('aPairAcrossTwoMonths', () => {
    it('namesTheClosedOneAndLeavesNothingToUndo', () => {
      for (const month of [OCTOBER, NOVEMBER]) {
        expect(monthsStoppingUndo(changeSet, [month])).toEqual([month]);
        expect(withoutMonths(changeSet, [month]).parts).toEqual([]);
      }
    });

    it('stopsNothingWhileBothMonthsAreOpenOrOnceBothAreClosed', () => {
      expect(monthsStoppingUndo(changeSet, [])).toEqual([]);
      expect(monthsStoppingUndo(changeSet, [OCTOBER, NOVEMBER])).toEqual([]);
    });
  });

  describe('aPairInOneMonth', () => {
    it('neverStopsUndo', () => {
      const one = unwrapResult(
        applyCommand(household, confirm('cardPaymentOut', 'cardPaymentIn'), contextWith()),
      ).changeSet;
      expect(monthsStoppingUndo(one, [NOVEMBER])).toEqual([]);
    });
  });
});

describe('transferCommands', () => {
  describe('anySequence', () => {
    const names = fc.constantFrom<HouseholdEntry>(
      'cardPaymentOut',
      'cardPaymentIn',
      'toSavings',
      'intoSavings',
      'shopping',
    );
    const numbers = fc.integer({ min: 1, max: 6 });
    const command = fc.oneof(
      fc.tuple(names, names, numbers).map(([from, to, n]) => confirm(from, to, n)),
      fc.tuple(names, names, numbers).map(([from, to, n]) => dismiss(from, to, n)),
      fc.tuple(names, numbers).map(([from, n]) => markOut(from, toSavings, n)),
      fc
        .tuple(
          fc.constantFrom(TRANSFER_COMMAND.unpair, TRANSFER_COMMAND.unmarkTransferOut),
          numbers,
        )
        .map(([kind, n]): Command => ({ kind, id: decisionId(n) })),
    );

    it('isUndoneStepByStepToTheExactStart', () => {
      fc.assert(
        fc.property(fc.array(command, { maxLength: 15 }), (commands) => {
          let model = acrossMonths;
          for (const next of commands) {
            const result = applyCommand(model, next, contextWith());
            if (result.ok) {
              const undo = invertChangeSet(result.value.changeSet);
              expect(applyChangeSet(result.value.model, undo, SHIPPED_REGISTRY)).toEqual(model);
              ({ model } = result.value);
            }
          }
        }),
      );
    });

    it('neverPutsALineInTwoTransfers', () => {
      fc.assert(
        fc.property(fc.array(command, { maxLength: 15 }), (commands) => {
          const model = commands.reduce((held, next) => {
            const result = applyCommand(held, next, contextWith());
            return result.ok ? result.value.model : held;
          }, acrossMonths);
          const taken = model.transfers.flatMap(decidedBy).map(lineKey);
          expect(new Set(taken).size).toBe(taken.length);
        }),
      );
    });
  });
});
