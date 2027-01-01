// ------------------------------
// change-set.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { createBudget } from '../budget/create-budget.js';
import { fixedClock } from '../domain/clock.js';
import { id } from '../domain/id.js';
import { localDate, yearMonth, yearMonthOf } from '../domain/local-date.js';
import {
  GLOBAL_SCOPE,
  PART_KIND,
  applyChangeSet,
  invertChangeSet,
  withoutMonths,
  type ChangeSet,
} from './change-set.js';
import { SHIPPED_REGISTRY } from '../startup.js';
import { HOUSEHOLD_CHANGE } from '../modules/household/changes.js';

const ACCOUNT = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const JANUARY = yearMonth('2027-01');
const FEBRUARY = yearMonth('2027-02');
const empty = createBudget('Household 2027', fixedClock(localDate('2027-01-01')), SHIPPED_REGISTRY);
const inJanuary = inventedTransaction(0, ACCOUNT, localDate('2027-01-20'));
const inFebruary = inventedTransaction(1, ACCOUNT, localDate('2027-02-03'));

/** Adds one January and one February transaction, as an import spanning both would. */
const added: ChangeSet = {
  parts: [inJanuary, inFebruary].map((transaction, index) => ({
    kind: HOUSEHOLD_CHANGE.transaction,
    scope: yearMonthOf(transaction.date),
    before: null,
    after: { index, value: transaction },
  })),
  touchedMonths: [JANUARY, FEBRUARY],
};

describe('applyChangeSet', () => {
  describe('transactionParts', () => {
    it('addsTheTransactionsInOrder', () => {
      expect(applyChangeSet(empty, added, SHIPPED_REGISTRY).transactions).toEqual([
        inJanuary,
        inFebruary,
      ]);
    });
  });
});

describe('invertChangeSet', () => {
  describe('transactionParts', () => {
    it('restoresTheModel', () => {
      const after = applyChangeSet(empty, added, SHIPPED_REGISTRY);
      expect(applyChangeSet(after, invertChangeSet(added), SHIPPED_REGISTRY)).toEqual(empty);
    });
  });
});

describe('withoutMonths', () => {
  describe('aClosedMonth', () => {
    it('dropsItsPartsAndTouchedMonth', () => {
      expect(withoutMonths(added, [JANUARY])).toEqual({
        parts: [added.parts[1]],
        touchedMonths: [FEBRUARY],
      });
    });

    it('letsUndoRemoveOnlyTheOpenMonthsRecords', () => {
      const after = applyChangeSet(empty, added, SHIPPED_REGISTRY);
      const undone = applyChangeSet(
        after,
        invertChangeSet(withoutMonths(added, [JANUARY])),
        SHIPPED_REGISTRY,
      );
      expect(undone.transactions).toEqual([inJanuary]);
    });
  });

  describe('noMonths', () => {
    it('keepsTheChangeSet', () => {
      expect(withoutMonths(added, [])).toEqual(added);
    });
  });

  describe('globalParts', () => {
    it('areNeverDropped', () => {
      const global: ChangeSet = {
        parts: [
          {
            kind: PART_KIND.enabledModules,
            scope: GLOBAL_SCOPE,
            before: [],
            after: ['household'],
          },
        ],
        touchedMonths: [],
      };
      expect(withoutMonths(global, [JANUARY])).toEqual(global);
    });
  });
});
