// ------------------------------
// category-usage.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { fixedClock } from '../../domain/clock.js';
import { localDate } from '../../domain/local-date.js';
import { categoriesInUse } from './category-usage.js';
import { createBudget } from '../../budget/create-budget.js';
import { id } from '../../domain/id.js';
import { CATEGORY_SET_BY } from './transaction.js';
import { describedAs, inventedCategoryId, inventedRule } from '#tests/support/invented-rules.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';

describe('categoriesInUse', () => {
  describe('aModelThatNothingRefersToACategoryIn', () => {
    it('isEmpty', () => {
      const model = createBudget('x', fixedClock(localDate('2026-11-29')));
      expect(categoriesInUse(model).size).toBe(0);
    });
  });

  describe('aRule', () => {
    it('putsItsCategoryInUseEvenWhenDisabled', () => {
      const model = {
        ...createBudget('x', fixedClock(localDate('2026-11-29'))),
        rules: [inventedRule(3, [describedAs('grocer')], { isDisabled: true })],
      };
      expect([...categoriesInUse(model)]).toEqual([inventedCategoryId(3)]);
    });
  });

  describe('aCategorizedTransactionLine', () => {
    it('putsItsCategoryInUse', () => {
      const category = id<'Category'>('cccccccc-0000-4000-8000-000000000001');
      const account = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
      const plain = inventedTransaction(0, account);
      const categorized = {
        ...plain,
        lines: [{ amount: plain.amount, categoryId: category, setBy: CATEGORY_SET_BY.manual }],
      };
      const model = {
        ...createBudget('x', fixedClock(localDate('2026-11-29'))),
        transactions: [plain, categorized],
      };
      expect([...categoriesInUse(model)]).toEqual([category]);
    });
  });
});
