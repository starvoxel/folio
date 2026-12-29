// ------------------------------
// rule-order.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Which rule wins (C1.7), worked out each time and never stored, and which rules can never win
 * because another always does (AD-9).
 */

import type { Id } from '../../../domain/id.js';
import { foldHeader } from '../import/header-matching.js';
import {
  CONDITION_KIND,
  TEXT_MATCH,
  type ConditionKind,
  type ConditionOf,
  type Rule,
  type RuleCondition,
  type TextMatch,
} from './rule.js';

/**
 * Put rules in the order they are tried: more conditions first, then a provider's rule before a
 * shared one, then the lower priority number. The id settles what is left, so the order never
 * depends on how the rules were listed.
 * @param rules - The rules.
 * @returns A new, sorted list.
 */
export function orderRules(rules: readonly Rule[]): readonly Rule[] {
  return [...rules].sort(compareRules);
}

/**
 * @param a - One rule.
 * @param b - Another.
 * @returns Below zero when `a` is tried first.
 */
function compareRules(a: Rule, b: Rule): number {
  return (
    b.conditions.length - a.conditions.length ||
    Number(a.profileId === null) - Number(b.profileId === null) ||
    a.priority - b.priority ||
    (a.id < b.id ? -1 : Number(a.id > b.id))
  );
}

/**
 * Find the rules that can never win: every transaction they fit also fits a rule tried earlier.
 * It reads the conditions only, so it can miss one (a pattern is compared by its text), but a rule
 * it names is certain never to win.
 * @param rules - The rules; a disabled one neither shadows nor is shadowed.
 * @returns For each such rule, the first rule that always wins over it.
 */
export function shadowedRules(rules: readonly Rule[]): ReadonlyMap<Id<'Rule'>, Id<'Rule'>> {
  const inOrder = orderRules(rules.filter((rule) => !rule.isDisabled));
  return new Map(
    inOrder.flatMap((rule, at) => {
      const winner = inOrder.slice(0, at).find((earlier) => alwaysFits(earlier, rule));
      return winner === undefined ? [] : [[rule.id, winner.id] as const];
    }),
  );
}

/**
 * @param earlier - A rule tried first.
 * @param rule - A later rule.
 * @returns True when every transaction that fits the later rule fits the earlier one.
 */
function alwaysFits(earlier: Rule, rule: Rule): boolean {
  return (
    (earlier.profileId === null || earlier.profileId === rule.profileId) &&
    earlier.conditions.every((wanted) => rule.conditions.some((given) => implies(given, wanted)))
  );
}

/** A description condition. */
type Described = ConditionOf<typeof CONDITION_KIND.description>;

/**
 * For each way the wanted text is compared, whether a description that fits the given condition
 * always fits it too. A pattern is compared by its text alone.
 */
const TEXT_IMPLIES: Readonly<Record<TextMatch, (given: Described, wanted: Described) => boolean>> =
  {
    [TEXT_MATCH.contains]: (given, wanted) =>
      given.match !== TEXT_MATCH.pattern &&
      foldHeader(given.text).includes(foldHeader(wanted.text)),
    [TEXT_MATCH.startsWith]: (given, wanted) =>
      (given.match === TEXT_MATCH.startsWith || given.match === TEXT_MATCH.exact) &&
      foldHeader(given.text).startsWith(foldHeader(wanted.text)),
    [TEXT_MATCH.exact]: (given, wanted) =>
      given.match === TEXT_MATCH.exact && foldHeader(given.text) === foldHeader(wanted.text),
    [TEXT_MATCH.pattern]: (given, wanted) =>
      given.match === TEXT_MATCH.pattern && given.text === wanted.text,
  };

/** For each kind, whether a line that fits the given condition always fits the wanted one too. */
const IMPLIES: {
  readonly [K in ConditionKind]: (given: ConditionOf<K>, wanted: ConditionOf<K>) => boolean;
} = {
  [CONDITION_KIND.description]: (given, wanted) => TEXT_IMPLIES[wanted.match](given, wanted),
  [CONDITION_KIND.amount]: (given, wanted) =>
    (wanted.min === null || (given.min !== null && given.min >= wanted.min)) &&
    (wanted.max === null || (given.max !== null && given.max <= wanted.max)),
  [CONDITION_KIND.account]: (given, wanted) => given.accountId === wanted.accountId,
  [CONDITION_KIND.field]: (given, wanted) =>
    foldHeader(given.column) === foldHeader(wanted.column) &&
    foldHeader(given.value) === foldHeader(wanted.value),
};

/**
 * @param given - A condition a line fits.
 * @param wanted - Another condition.
 * @returns True when the line then always fits the other one too.
 */
function implies<K extends ConditionKind>(given: RuleCondition, wanted: ConditionOf<K>): boolean {
  const kind: K = wanted.kind;
  return isOfKind(given, kind) && IMPLIES[kind](given, wanted);
}

/**
 * @param condition - A condition.
 * @param kind - A kind.
 * @returns True when the condition is of that kind.
 */
function isOfKind<K extends ConditionKind>(
  condition: RuleCondition,
  kind: K,
): condition is ConditionOf<K> {
  return condition.kind === kind;
}
