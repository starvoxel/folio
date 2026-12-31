// ------------------------------
// remove-rules.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Removes the rules that belong to something being deleted, which could never match again. */

import type { BudgetModel } from '../../../budget/model.js';
import { GLOBAL_SCOPE, type ChangePart } from '../../../commands/change-set.js';
import { HOUSEHOLD_CHANGE } from '../changes.js';
import type { Rule } from './rule.js';

/**
 * Lines the rules categorized keep their category, as when a person deletes a rule.
 * @param model - The model.
 * @param isRemoved - Picks the rules.
 * @returns The parts that remove them, the last first, so undo puts each back in its place.
 */
export function removeRules(
  model: BudgetModel,
  isRemoved: (rule: Rule) => boolean,
): readonly ChangePart[] {
  return model.rules
    .flatMap((value, index): ChangePart[] =>
      isRemoved(value)
        ? [
            {
              kind: HOUSEHOLD_CHANGE.rule,
              scope: GLOBAL_SCOPE,
              before: { index, value },
              after: null,
            },
          ]
        : [],
    )
    .reverse();
}
