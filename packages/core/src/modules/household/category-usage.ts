// ------------------------------
// category-usage.ts
//
// Author: Starvoxel AI Agent - 2026-11-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The set of categories in use: transaction lines and rules today; months when they exist (S1.6). */

import type { Id } from '../../domain/id.js';
import type { BudgetModel } from '../../budget/model.js';

/**
 * Find the categories that something refers to, so a template cannot replace them (S1.6). Today
 * that is transaction lines and rules; the plan that adds months extends this to read them too.
 * @param model - The model.
 * @returns The ids of the categories in use.
 */
export function categoriesInUse(model: BudgetModel): ReadonlySet<Id<'Category'>> {
  return new Set([
    ...model.transactions
      .flatMap((transaction) => transaction.lines)
      .flatMap((line) => (line.categoryId === null ? [] : [line.categoryId])),
    ...model.rules.map((rule) => rule.categoryId),
  ]);
}
