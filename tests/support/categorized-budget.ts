// ------------------------------
// categorized-budget.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A small invented budget for the categorization commands: two months, two banks, a few shops. */

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { createBudget } from '../../packages/core/src/budget/create-budget.js';
import type { Command } from '../../packages/core/src/commands/command.js';
import { COMMAND_KIND } from '../../packages/core/src/commands/command-kind.js';
import { fixedClock } from '../../packages/core/src/domain/clock.js';
import { id, type Id } from '../../packages/core/src/domain/id.js';
import { localDate, yearMonth } from '../../packages/core/src/domain/local-date.js';
import { money } from '../../packages/core/src/domain/money.js';
import { CATEGORY_COMMAND } from '../../packages/core/src/modules/household/category-commands.js';
import { RULE_COMMAND } from '../../packages/core/src/modules/household/rules/rule-commands.js';
import type { RuleCondition } from '../../packages/core/src/modules/household/rules/rule.js';
import {
  lineByRule,
  type LineRef,
  type Transaction,
  type TransactionLine,
} from '../../packages/core/src/modules/household/transaction.js';
import { inventedCategoryId, inventedRuleId } from './invented-rules.js';
import { inventedTransaction } from './invented-transactions.js';
import { run } from './run-command.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';

/** The budget's categories: Food has Groceries and Dining under it. */
export const CATEGORY = {
  food: inventedCategoryId(1),
  groceries: inventedCategoryId(2),
  dining: inventedCategoryId(3),
  travel: inventedCategoryId(4),
} as const;

/** One account at each of two banks with a built-in profile. */
export const BANK_ACCOUNT = {
  eq: id<'Account'>('aaaaaaaa-0000-4000-8000-0000000000e1'),
  td: id<'Account'>('aaaaaaaa-0000-4000-8000-0000000000d1'),
} as const;

/** The two months the budget has transactions in. */
export const [NOVEMBER, DECEMBER] = [yearMonth('2026-11'), yearMonth('2026-12')];

/** The budget's transactions, by what they are for. */
export const SHOP = {
  grocerNovember: 0,
  grocerDecember: 1,
  cafeDecember: 2,
  transitDecember: 3,
  grocerTdDecember: 4,
} as const;

/** One of the budget's transactions. */
type Shop = (typeof SHOP)[keyof typeof SHOP];

const ROWS: Readonly<Record<Shop, Pick<Transaction, 'accountId' | 'date' | 'description'>>> = {
  [SHOP.grocerNovember]: {
    accountId: BANK_ACCOUNT.eq,
    date: localDate('2026-11-20'),
    description: 'MAPLE LANE GROCER #0142',
  },
  [SHOP.grocerDecember]: {
    accountId: BANK_ACCOUNT.eq,
    date: localDate('2026-12-04'),
    description: 'Maple Lane Grocer',
  },
  [SHOP.cafeDecember]: {
    accountId: BANK_ACCOUNT.eq,
    date: localDate('2026-12-05'),
    description: 'CAFE DU COIN',
  },
  [SHOP.transitDecember]: {
    accountId: BANK_ACCOUNT.eq,
    date: localDate('2026-12-06'),
    description: 'NORTHWIND TRANSIT 88317',
  },
  [SHOP.grocerTdDecember]: {
    accountId: BANK_ACCOUNT.td,
    date: localDate('2026-12-07'),
    description: 'MAPLE LANE GROCER #0098',
  },
};

/**
 * @param shop - One of the budget's transactions.
 * @returns Its id.
 */
export function transactionId(shop: Shop): Id<'Transaction'> {
  return inventedTransaction(shop, ROWS[shop].accountId).id;
}

/**
 * @param shop - One of the budget's transactions.
 * @param line - The position of the line.
 * @returns A reference to the line.
 */
export function lineOf(shop: Shop, line = 0): LineRef {
  return { transactionId: transactionId(shop), line };
}

/**
 * @param model - A model made from the budget.
 * @param shop - One of its transactions.
 * @returns The transaction's lines.
 * @throws {Error} When the model no longer has it.
 */
export function linesOf(model: BudgetModel, shop: Shop): readonly TransactionLine[] {
  const row = model.transactions.find((held) => held.id === transactionId(shop));
  if (row === undefined) {
    throw new Error('No such transaction');
  }
  return row.lines;
}

/**
 * @param model - A model made from the budget.
 * @param shop - One of its transactions.
 * @returns The category of its first line.
 */
export function categoryOf(model: BudgetModel, shop: Shop): Id<'Category'> | null {
  return linesOf(model, shop)[0]?.categoryId ?? null;
}

/**
 * @param index - Makes the rule distinct.
 * @param categoryId - The category it gives.
 * @param conditions - Its conditions.
 * @param profileId - The provider profile it belongs to, or null.
 * @returns The command that adds a rule.
 */
export function addRule(
  index: number,
  categoryId: Id<'Category'>,
  conditions: readonly RuleCondition[],
  profileId: string | null = null,
): Extract<Command, { kind: typeof RULE_COMMAND.addRule }> {
  return {
    kind: RULE_COMMAND.addRule,
    id: inventedRuleId(index),
    profileId,
    conditions,
    categoryId,
  };
}

const SETUP: readonly Command[] = [
  ...(['eq', 'td'] as const).map((bank): Command => ({
    kind: COMMAND_KIND.addAccount,
    id: BANK_ACCOUNT[bank],
    name: `Invented ${bank}`,
    type: 'chequing',
    household: {
      provider: { eq: 'eq-bank', td: 'td' }[bank],
      includeInAnalysis: true,
      transferTreatment: 'spending',
    },
  })),
  { kind: CATEGORY_COMMAND.addCategory, id: CATEGORY.food, name: 'Food', parentId: null },
  {
    kind: CATEGORY_COMMAND.addCategory,
    id: CATEGORY.groceries,
    name: 'Groceries',
    parentId: CATEGORY.food,
  },
  {
    kind: CATEGORY_COMMAND.addCategory,
    id: CATEGORY.dining,
    name: 'Dining',
    parentId: CATEGORY.food,
  },
  { kind: CATEGORY_COMMAND.addCategory, id: CATEGORY.travel, name: 'Travel', parentId: null },
];

/** The budget before anything is categorized. Each transaction is money out of 100.00. */
export const CATEGORIZED_BUDGET: BudgetModel = {
  ...SETUP.reduce<BudgetModel>(
    (model, command) => run(model, command),
    createBudget('Invented', fixedClock(localDate('2026-12-29')), SHIPPED_REGISTRY),
  ),
  transactions: Object.values(SHOP).map((shop) => ({
    ...inventedTransaction(shop, ROWS[shop].accountId),
    ...ROWS[shop],
    amount: money(-10_000),
    lines: [lineByRule(money(-10_000), null)],
  })),
};
