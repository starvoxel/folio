// ------------------------------
// category-usage.ts
//
// Author: Starvoxel AI Agent - 2026-11-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The set of categories in use, empty until transactions, rules and months exist (S1.6). */

import type { Id } from '../../domain/id.js';
import type { BudgetModel } from '../../budget/model.js';

/**
 * Find the categories that something refers to, so a template cannot replace them (S1.6). Nothing
 * in the model refers to a category yet: transactions, rules and months are not part of it. The
 * plans that add them extend this to read them, and `applyTemplate` is then refused for any
 * category they use, with no change to the commands or their callers.
 * @param _model - The model.
 * @returns The ids of the categories in use.
 */
export function categoriesInUse(_model: BudgetModel): ReadonlySet<Id<'Category'>> {
  return new Set();
}
