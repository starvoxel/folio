// ------------------------------
// enable-household.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What switching the Household module on adds to a model that lacks it. */

import type { AccountPlan, EnableChoice } from '../../commands/account-participant.js';
import { GLOBAL_SCOPE, type ChangePart } from '../../commands/change-set.js';
import type { BudgetModel } from '../../budget/model.js';
import { err, ok } from '../../support/result.js';
import { ACCOUNT_SETTINGS_FAILURE, planNewSettings } from './account-settings.js';
import { INCOME_CATEGORY_ID, INCOME_CATEGORY_NAME } from './category.js';
import { HOUSEHOLD_CHANGE } from './changes.js';
import { accountDefaults } from './household-account.js';

/**
 * What switching Household on needs that the model may lack: the Income category, and the settings
 * of accounts added while it was off. An account whose type has no defaults gets none unless the
 * person chose, and can be given them later.
 * @param model - The model.
 * @param choices - What the person chose about accounts.
 * @returns The changes that add them, or why a choice cannot be taken.
 */
export function enableHousehold(model: BudgetModel, choices: readonly EnableChoice[]): AccountPlan {
  const parts: ChangePart[] = [...incomeCategory(model)];
  let index = model.householdAccounts.length;
  for (const account of model.accounts) {
    const chosen = choices.find(({ id }) => id === account.id)?.household;
    const isSet = model.householdAccounts.some(({ id }) => id === account.id);
    if (chosen === null || (chosen !== undefined && isSet)) {
      return err({ code: ACCOUNT_SETTINGS_FAILURE.choiceNotNeeded });
    }
    if (isSet || (chosen === undefined && accountDefaults(account.type) === null)) {
      continue;
    }
    const settings = planNewSettings(account, chosen ?? {}, index);
    if (!settings.ok) {
      return settings;
    }
    parts.push(...settings.value);
    index += 1;
  }
  return ok(parts);
}

/**
 * @param model - The model.
 * @returns The change that adds the Income category, none when it is there.
 */
function incomeCategory(model: BudgetModel): readonly ChangePart[] {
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
