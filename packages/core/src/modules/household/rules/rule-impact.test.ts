// ------------------------------
// rule-impact.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  BANK_ACCOUNT,
  CATEGORIZED_BUDGET,
  CATEGORY,
  SHOP,
  addRule,
  categoryOf,
} from '#tests/support/categorized-budget.js';
import { describedAs, inventedRule, inventedRuleId } from '#tests/support/invented-rules.js';
import { run } from '#tests/support/run-command.js';
import type { BudgetModel } from '../../../budget/model.js';
import { localDate } from '../../../domain/local-date.js';
import { money } from '../../../domain/money.js';
import type { RuleRow } from '../import/import-seams.js';
import { runRules } from './rule-impact.js';
import { CONDITION_KIND, type Rule } from './rule.js';

const { groceries, dining } = CATEGORY;
const ROW: RuleRow = {
  accountId: BANK_ACCOUNT.eq,
  date: localDate('2026-12-20'),
  description: 'MAPLE LANE GROCER',
  amount: money(-4_210),
  profileId: 'eq-bank',
  cells: [
    { column: 'Merchant Code', value: '5411' },
    { column: 'merchant  code', value: '5812' },
  ],
};
const byCode = { kind: CONDITION_KIND.field, column: 'merchant code', value: '5411' };

/**
 * @param rules - The budget's rules.
 * @param row - The row.
 * @returns The position of the rule that fits, counting from 1, or null.
 */
function winner(rules: readonly Rule[], row: RuleRow = ROW): number | null {
  const [match] = runRules({ ...CATEGORIZED_BUDGET, rules }, [row]).matches;
  const at = rules.findIndex((rule) => rule.id === match?.ruleId);
  return at < 0 ? null : at + 1;
}

describe('runRules', () => {
  describe('aProviderRule', () => {
    it('runsOnlyOnFilesOfItsBankAndThenBeatsASharedOne', () => {
      const shared = inventedRule(1, [describedAs('maple')], { categoryId: groceries });
      const ofBank = { ...shared, id: inventedRuleId(2), profileId: 'eq-bank' };
      expect(winner([shared, ofBank])).toBe(2);
      expect(winner([shared, ofBank], { ...ROW, profileId: 'td' })).toBe(1);
    });
  });

  describe('aRuleOnAColumnOfTheBank', () => {
    it('readsTheCellAndOfTwoWithOneNameTheFirst', () => {
      const rule = inventedRule(1, [byCode], { categoryId: groceries });
      expect(winner([rule])).toBe(1);
      expect(winner([rule], { ...ROW, cells: ROW.cells.slice(1) })).toBeNull();
    });
  });

  describe('aRuleWhoseCategoryIsArchivedOrMissing', () => {
    it('neverRuns', () => {
      const rule = inventedRule(1, [describedAs('maple')], { categoryId: groceries });
      const archived = {
        rules: [rule],
        categories: CATEGORIZED_BUDGET.categories.map((each) => ({ ...each, isArchived: true })),
      };
      expect(runRules(archived, [ROW]).matches).toEqual([null]);
      expect(runRules({ rules: [rule], categories: [] }, [ROW]).matches).toEqual([null]);
    });
  });
});

describe('linesChangedByRules', () => {
  const withCells = (model: BudgetModel): BudgetModel => ({
    ...model,
    transactions: model.transactions.map((row, index) =>
      index === SHOP.cafeDecember
        ? { ...row, source: { ...row.source, cells: [{ column: 'Merchant Code', value: '5411' }] } }
        : row,
    ),
  });

  describe('aRuleOnAColumnOfTheBank', () => {
    it('recategorizesPastTransactionsWithThatCell', () => {
      const model = run(withCells(CATEGORIZED_BUDGET), addRule(1, dining, [byCode]));
      expect(categoryOf(model, SHOP.cafeDecember)).toBe(dining);
      expect(categoryOf(model, SHOP.grocerDecember)).toBeNull();
    });
  });
});
