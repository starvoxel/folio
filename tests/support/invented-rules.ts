// ------------------------------
// invented-rules.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Invented categorization rules and lines for tests, with no real merchant, amount or account. */

import { id, type Id } from '../../packages/core/src/domain/id.js';
import { money } from '../../packages/core/src/domain/money.js';
import type { RuleLine } from '../../packages/core/src/modules/household/rules/rule-engine.js';
import {
  CONDITION_KIND,
  TEXT_MATCH,
  type Rule,
  type RuleCondition,
  type TextMatch,
} from '../../packages/core/src/modules/household/rules/rule.js';
import { CATEGORY_SET_BY } from '../../packages/core/src/modules/household/transaction.js';

/** Descriptions as banks tend to write them: upper case, store numbers, accents, extra spaces. */
export const INVENTED_DESCRIPTIONS = [
  'MAPLE LANE GROCER #0142',
  'Maple  Lane Grocer',
  'CAFÉ DU COIN',
  'NORTHWIND TRANSIT 88317',
  'PAYMENT - THANK YOU',
] as const;

/**
 * @param index - Makes the id distinct.
 * @returns The id of an invented rule.
 */
export function inventedRuleId(index: number): Id<'Rule'> {
  return id<'Rule'>(`4e000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
}

/**
 * @param index - Makes the id distinct.
 * @returns The id of an invented category.
 */
export function inventedCategoryId(index: number): Id<'Category'> {
  return id<'Category'>(`ca000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
}

/**
 * @param text - What to look for.
 * @param match - How to compare.
 * @returns A condition on the description.
 */
export function describedAs(text: string, match: TextMatch = TEXT_MATCH.contains): RuleCondition {
  return { kind: CONDITION_KIND.description, match, text };
}

/**
 * Invent a shared, enabled rule.
 * @param index - Makes the id, category and priority distinct.
 * @param conditions - Its conditions.
 * @param changes - Fields to change.
 * @returns The rule.
 */
export function inventedRule(
  index: number,
  conditions: readonly RuleCondition[],
  changes: Partial<Rule> = {},
): Rule {
  return {
    id: inventedRuleId(index),
    profileId: null,
    conditions,
    categoryId: inventedCategoryId(index),
    priority: index,
    isDisabled: false,
    ...changes,
  };
}

/**
 * Invent an uncategorized line.
 * @param changes - Fields to change.
 * @returns The line.
 */
export function inventedRuleLine(changes: Partial<RuleLine> = {}): RuleLine {
  return {
    accountId: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
    profileId: 'maple-bank',
    description: INVENTED_DESCRIPTIONS[0],
    amount: money(-4210),
    fields: new Map([['merchant code', '5411']]),
    setBy: CATEGORY_SET_BY.none,
    ...changes,
  };
}
