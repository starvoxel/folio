// ------------------------------
// enable-household.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What switching the Household module on adds to a model that lacks it: the Income category. */

import { GLOBAL_SCOPE, type ChangePart } from '../../commands/change-set.js';
import type { BudgetModel } from '../../budget/model.js';
import { INCOME_CATEGORY_ID, INCOME_CATEGORY_NAME } from './category.js';
import { HOUSEHOLD_CHANGE } from './changes.js';

/**
 * What switching Household on needs that the model may lack: the Income category.
 * @param model - The model.
 * @returns The changes that add it, none when it is there.
 */
export function enableHousehold(model: BudgetModel): readonly ChangePart[] {
  if (model.categories.some((category) => category.id === INCOME_CATEGORY_ID)) {
    return [];
  }
  return [
    {
      kind: HOUSEHOLD_CHANGE.category,
      scope: GLOBAL_SCOPE,
      before: null,
      after: {
        index: 0,
        value: {
          id: INCOME_CATEGORY_ID,
          name: INCOME_CATEGORY_NAME,
          parentId: null,
          isArchived: false,
        },
      },
    },
  ];
}
