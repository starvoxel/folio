// ------------------------------
// classify.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  ALL_ANSWERS,
  CLASSIFIED_HOUSEHOLD,
  HOUSEHOLD_ACCOUNT,
  householdTransaction,
  householdTransferOf,
  statedAnswers,
  type HouseholdEntry,
} from '#tests/support/classified-household.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { id } from '../../domain/id.js';
import { localDate, yearMonth } from '../../domain/local-date.js';
import { money, sumMoney } from '../../domain/money.js';
import {
  classifierAreas,
  classify,
  classifyMonth,
  TRANSFER_ANSWER,
  TREATMENT,
  type Treatment,
} from './classify.js';
import { CATEGORY_SET_BY, type Transaction } from './transaction.js';

const NOVEMBER = yearMonth('2026-11');
const areas = classifierAreas(CLASSIFIED_HOUSEHOLD, householdTransferOf);

/**
 * @param name - A transaction of the answer sheet.
 * @returns The treatment of each of its lines.
 */
function treatmentsOf(name: HouseholdEntry): readonly Treatment[] {
  const transaction = householdTransaction(name);
  return transaction.lines.map((_line, index) => classify(transaction, index, areas));
}

/**
 * Check entries against the answer sheet.
 * @param names - Transactions of the answer sheet.
 */
function expectAnswers(...names: readonly HouseholdEntry[]): void {
  for (const name of names) {
    expect(treatmentsOf(name), name).toEqual(statedAnswers(name));
  }
}

describe('classify', () => {
  describe('confirmedFraud', () => {
    it('isExcludedEvenWhenPaired', () => {
      expectAnswers('fraudOnCard', 'fraudThatIsAlsoPaired');
    });
  });

  describe('anExcludedAccountsOwnLine', () => {
    it('isExcludedWhateverItsCategoryOrPair', () => {
      expectAnswers('interestOnSavings', 'intoSavings');
    });
  });

  describe('aConfirmedPair', () => {
    it('isNeutralBetweenIncludedAccounts', () => {
      expectAnswers('cardPaymentOut', 'cardPaymentIn');
    });

    it('takesTheExcludedAccountsSettingWhenMoneyGoesIn', () => {
      expectAnswers('toSavings', 'mortgagePayment');
    });

    it('isNeutralWhenMoneyComesBackOut', () => {
      expectAnswers('backFromSavings');
    });

    it('isNeutralWhenTheOtherAccountHasNoHouseholdSettings', () => {
      const transferOf = (): ReturnType<typeof householdTransferOf> => ({
        kind: TRANSFER_ANSWER.paired,
        otherAccountId: id<'Account'>('ac000000-0000-4000-8000-00000000ffff'),
      });
      expect(
        classify(
          householdTransaction('shopping'),
          0,
          classifierAreas(CLASSIFIED_HOUSEHOLD, transferOf),
        ),
      ).toEqual({ kind: TREATMENT.neutralTransfer });
    });
  });

  describe('aMarkedTransferOut', () => {
    it('countsAsItWasMarked', () => {
      expectAnswers('markedAsSavings', 'markedAsSpending');
    });
  });

  describe('anIncomeCategory', () => {
    it('isIncome', () => {
      expectAnswers('pay');
    });
  });

  describe('anyOtherLine', () => {
    it('isSpendingInItsOwnCategory', () => {
      expectAnswers('shopping', 'uncategorized');
    });

    it('keepsARefundInItsCategoryWithMoneyIn', () => {
      expectAnswers('refund');
      expect(householdTransaction('refund').amount).toBeGreaterThan(0);
    });
  });

  describe('aSplitTransaction', () => {
    it('isClassifiedLineByLine', () => {
      expectAnswers('split');
    });
  });

  describe('anUnknownLine', () => {
    it('throwsRangeError', () => {
      expect(() => classify(householdTransaction('pay'), 1, areas)).toThrow(RangeError);
    });
  });
});

describe('classifyMonth', () => {
  describe('theAnswerSheet', () => {
    it('returnsTheStatedAnswerForEveryLine', () => {
      const lines = classifyMonth(CLASSIFIED_HOUSEHOLD, NOVEMBER, householdTransferOf);
      expect(lines.map((line) => line.treatment)).toEqual(ALL_ANSWERS);
    });
  });

  describe('aMonthWithNoTransactions', () => {
    it('returnsNoLines', () => {
      expect(
        classifyMonth(CLASSIFIED_HOUSEHOLD, yearMonth('2026-10'), householdTransferOf),
      ).toEqual([]);
    });
  });

  describe('anyHousehold', () => {
    const cents = fc.integer({ min: -1_000_000, max: 1_000_000 });
    const transactions = fc.array(
      fc.record({
        accountId: fc.constantFrom(...Object.values(HOUSEHOLD_ACCOUNT)),
        date: fc.constantFrom(localDate('2026-11-03'), localDate('2026-12-03')),
        parts: fc.array(
          fc.record({
            cents,
            categoryId: fc.option(
              fc.constantFrom(...CLASSIFIED_HOUSEHOLD.categories.map((category) => category.id)),
            ),
          }),
          { minLength: 1, maxLength: 3 },
        ),
        isFraud: fc.boolean(),
      }),
      { maxLength: 30 },
    );
    const built = transactions.map((rows) =>
      rows.map((row, index): Transaction => ({
        ...inventedTransaction(index, row.accountId, row.date),
        amount: sumMoney(row.parts.map((part) => money(part.cents))),
        lines: row.parts.map((part) => ({
          amount: money(part.cents),
          categoryId: part.categoryId,
          setBy: part.categoryId === null ? CATEGORY_SET_BY.none : CATEGORY_SET_BY.manual,
        })),
        fraud: row.isFraud ? { note: 'Not ours' } : null,
      })),
    );

    it('countsEveryLineOfTheMonthOnce', () => {
      fc.assert(
        fc.property(built, (rows) => {
          const model = { ...CLASSIFIED_HOUSEHOLD, transactions: rows };
          const lines = classifyMonth(model, NOVEMBER, () => null);
          const inMonth = rows.filter((row) => row.date.startsWith(NOVEMBER));
          const keys = lines.map(({ ref }) => `${ref.transactionId}#${String(ref.line)}`);
          expect(new Set(keys).size).toBe(inMonth.flatMap((row) => row.lines).length);
          expect(keys).toHaveLength(new Set(keys).size);
          expect(sumMoney(lines.map((line) => line.amount))).toBe(
            sumMoney(inMonth.map((row) => row.amount)),
          );
        }),
      );
    });

    it('givesTheSameTreatmentsInAnyOrder', () => {
      fc.assert(
        fc.property(built, (rows) => {
          const treatments = (transactionsInOrder: readonly Transaction[]): Map<string, unknown> =>
            new Map(
              classifyMonth(
                { ...CLASSIFIED_HOUSEHOLD, transactions: transactionsInOrder },
                NOVEMBER,
                () => null,
              ).map(({ ref, treatment }) => [
                `${ref.transactionId}#${String(ref.line)}`,
                treatment,
              ]),
            );
          expect(treatments([...rows].reverse())).toEqual(treatments(rows));
        }),
      );
    });
  });
});
