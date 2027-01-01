// ------------------------------
// rules-budget.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A budget with no transactions whose rules know some rows of the EQ Bank fixture. */

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { createBudget } from '../../packages/core/src/budget/create-budget.js';
import { COMMAND_KIND } from '../../packages/core/src/commands/command-kind.js';
import type { Command } from '../../packages/core/src/commands/command.js';
import { fixedClock } from '../../packages/core/src/domain/clock.js';
import { id } from '../../packages/core/src/domain/id.js';
import { localDate } from '../../packages/core/src/domain/local-date.js';
import { money } from '../../packages/core/src/domain/money.js';
import { CATEGORY_COMMAND } from '../../packages/core/src/modules/household/category-commands.js';
import { instantiateTemplate } from '../../packages/core/src/modules/household/category-templates.js';
import { RULE_COMMAND } from '../../packages/core/src/modules/household/rules/rule-commands.js';
import {
  CONDITION_KIND,
  type RuleCondition,
} from '../../packages/core/src/modules/household/rules/rule.js';
import { describedAs, inventedCategoryId, inventedRuleId } from './invented-rules.js';
import { run } from './run-command.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';

/** The budget's account, at EQ Bank. */
export const RULES_ACCOUNT_ID = id<'Account'>('ac000000-0000-4000-8000-000000000003');

/** The rules, by the name of the category they set. The Pay rule runs on EQ Bank files only. */
const RULES = {
  Pay: { index: 1, conditions: [describedAs('direct deposit')], profileId: 'eq-bank' },
  'Other income': { index: 2, conditions: [describedAs('interest earned')], profileId: null },
  Housing: {
    index: 3,
    conditions: [
      describedAs('painter'),
      { kind: CONDITION_KIND.amount, min: money(-20_000), max: money(-10_000) },
    ],
    profileId: null,
  },
} as const satisfies Readonly<
  Record<
    string,
    {
      readonly index: number;
      readonly conditions: readonly RuleCondition[];
      readonly profileId: string | null;
    }
  >
>;

/** @returns The commands that fill the budget. */
export function rulesCommands(): readonly Command[] {
  let made = 0;
  const categories = instantiateTemplate('simple', () => inventedCategoryId((made += 1)));
  return [
    {
      kind: COMMAND_KIND.addAccount,
      id: RULES_ACCOUNT_ID,
      name: 'Rainy day savings',
      type: 'savings',
      household: { provider: 'eq-bank' },
    },
    { kind: CATEGORY_COMMAND.applyTemplate, categories },
    ...Object.entries(RULES).flatMap(([name, { index, conditions, profileId }]): Command[] => {
      const category = categories.find((each) => each.name === name);
      return category === undefined
        ? []
        : [
            {
              kind: RULE_COMMAND.addRule,
              id: inventedRuleId(index),
              profileId,
              conditions,
              categoryId: category.id,
            },
          ];
    }),
  ];
}

/** @returns The budget. */
export function rulesBudget(): BudgetModel {
  return rulesCommands().reduce<BudgetModel>(
    (model, command) => run(model, command),
    createBudget(
      'Household 2027',
      fixedClock(localDate('2026-12-24'), 1_798_000_000_000),
      SHIPPED_REGISTRY,
    ),
  );
}
