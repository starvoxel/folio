// ------------------------------
// rule-schema.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The schema of the `rules` part. A budget file is untrusted, so its rules are checked on reading. */

import { z } from 'zod';

import { idSchema, moneySchema } from '../../../support/schema.js';
import { stableStringify } from '../../../file/stable-json.js';
import { foldHeader } from '../import/header-matching.js';
import { MAX_PATTERN_LENGTH } from './pattern.js';
import { CONDITION_KIND, TEXT_MATCH, type Rule, type RuleCondition } from './rule.js';

/** The longest text of a condition; a pattern has the engine's own limit. */
export const MAX_CONDITION_TEXT = MAX_PATTERN_LENGTH;

/** The most conditions one rule can have. */
export const MAX_CONDITIONS = 20;

const conditionText = z
  .string()
  .max(MAX_CONDITION_TEXT)
  .refine((text) => text.trim() !== '', { error: 'Empty' });

const conditionSchema: z.ZodType<RuleCondition> = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal(CONDITION_KIND.description),
    match: z.enum(TEXT_MATCH),
    text: conditionText,
  }),
  z
    .object({
      kind: z.literal(CONDITION_KIND.amount),
      min: moneySchema.nullable(),
      max: moneySchema.nullable(),
    })
    .refine(({ min, max }) => (min === null || max === null ? min !== max : min <= max), {
      error: 'Not a range',
    }),
  z.object({
    kind: z.literal(CONDITION_KIND.account),
    accountId: idSchema<'Account'>(),
  }),
  z.object({
    kind: z.literal(CONDITION_KIND.field),
    column: conditionText,
    value: conditionText,
  }),
]);

/**
 * One rule. A pattern is not compiled here: a rule whose pattern the engine refuses never matches
 * and is reported by `createRuleEngine`, so one bad rule cannot stop the whole budget opening.
 */
export const ruleSchema: z.ZodType<Rule> = z.object({
  id: idSchema<'Rule'>(),
  profileId: z.string().min(1).nullable(),
  conditions: z
    .array(conditionSchema)
    .min(1)
    .max(MAX_CONDITIONS)
    .refine(areDistinct, { error: 'Repeated condition' }),
  categoryId: idSchema<'Category'>(),
  priority: z.number().int().nonnegative(),
  isDisabled: z.boolean(),
});

/** The `rules` part: every rule, in no particular order. */
export const rulesPartSchema = z.array(ruleSchema);

/**
 * @param conditions - A rule's conditions.
 * @returns True when none is repeated, which would raise the rule's precedence for nothing.
 */
function areDistinct(conditions: readonly RuleCondition[]): boolean {
  const keys = conditions.map((each) => stableStringify(asCompared(each), 0));
  return new Set(keys).size === conditions.length;
}

/**
 * @param condition - A condition.
 * @returns It with its text as the engine compares it, so two that differ only in case are one.
 */
function asCompared(condition: RuleCondition): RuleCondition {
  if (condition.kind === CONDITION_KIND.field) {
    const { column, value } = condition;
    return { ...condition, column: foldHeader(column), value: foldHeader(value) };
  }
  return condition.kind === CONDITION_KIND.description && condition.match !== TEXT_MATCH.pattern
    ? { ...condition, text: foldHeader(condition.text) }
    : condition;
}
