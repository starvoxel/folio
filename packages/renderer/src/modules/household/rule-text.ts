// ------------------------------
// rule-text.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Says in a few words what a rule looks for, wherever one is shown. */

import {
  CONDITION_KIND,
  TEXT_MATCH,
  type Account,
  type Money,
  type Rule,
  type RuleCondition,
  type TextMatch,
} from '@folio/core';

import { formatMoney } from '../../app/money-label.js';

const TEXT_MATCH_TEXT: Readonly<Record<TextMatch, (text: string) => string>> = {
  [TEXT_MATCH.contains]: (text) => `“${text}”`,
  [TEXT_MATCH.startsWith]: (text) => `starts with “${text}”`,
  [TEXT_MATCH.exact]: (text) => `exactly “${text}”`,
  [TEXT_MATCH.pattern]: (text) => `pattern ${text}`,
};

/**
 * @param rule - A rule.
 * @param accounts - The budget's accounts, for the names of those the rule is about.
 * @returns Its conditions, such as "“grocer”, $10.00 to $20.00".
 */
export function ruleText(rule: Rule, accounts: readonly Account[]): string {
  return rule.conditions.map((condition) => conditionText(condition, accounts)).join(', ');
}

/**
 * @param condition - A condition.
 * @param accounts - The budget's accounts.
 * @returns What it looks for.
 */
function conditionText(condition: RuleCondition, accounts: readonly Account[]): string {
  if (condition.kind === CONDITION_KIND.description) {
    return TEXT_MATCH_TEXT[condition.match](condition.text);
  }
  if (condition.kind === CONDITION_KIND.amount) {
    return amountText(condition.min, condition.max);
  }
  if (condition.kind === CONDITION_KIND.merchantCategory) {
    return `bank category “${condition.category}”`;
  }
  const account = accounts.find(({ id }) => id === condition.accountId);
  return account === undefined ? 'a deleted account' : `in ${account.name}`;
}

/**
 * @param min - The lowest amount, or null.
 * @param max - The highest amount, or null.
 * @returns The amounts that fit.
 */
function amountText(min: Money | null, max: Money | null): string {
  if (min !== null && max !== null) {
    return min === max ? formatMoney(min) : `${formatMoney(min)} to ${formatMoney(max)}`;
  }
  return min === null
    ? `${max === null ? '' : formatMoney(max)} or less`
    : `${formatMoney(min)} or more`;
}
