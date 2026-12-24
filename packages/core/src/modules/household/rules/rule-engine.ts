// ------------------------------
// rule-engine.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Finds the rule that categorizes a transaction line (C1.7). It has no I/O, clock or model access,
 * so a preview of a rule's effect and the effect itself are the same function (C1.8, C1.9).
 */

import type { Id } from '../../../domain/id.js';
import type { Money } from '../../../domain/money.js';
import { ok, type Result } from '../../../support/result.js';
import { CATEGORY_SET_BY, type CategorySetBy } from '../transaction.js';
import { foldHeader } from '../import/header-matching.js';
import { compilePattern, type PatternFailure } from './pattern.js';
import {
  CONDITION_KIND,
  TEXT_MATCH,
  type ConditionKind,
  type ConditionOf,
  type Rule,
  type TextMatch,
} from './rule.js';
import { orderRules } from './rule-order.js';

/** What the engine reads about one transaction line. */
export interface RuleLine {
  readonly accountId: Id<'Account'>;
  /** The provider profile the account uses, or null when it has none. */
  readonly profileId: string | null;
  readonly description: string;
  readonly amount: Money;
  /** The cells of the provider's row by column name folded with `foldHeader`; empty when unknown. */
  readonly fields: ReadonlyMap<string, string>;
  readonly setBy: CategorySetBy;
}

/** The rule that won, and its category. */
export interface RuleMatch {
  readonly ruleId: Id<'Rule'>;
  readonly categoryId: Id<'Category'>;
}

/** What the rules say about one line. */
export interface RuleOutcome {
  /** Null when no rule fits, or the category was set by hand (C1.11). */
  readonly match: RuleMatch | null;
  /** Rules passed over because the description is too long for a pattern, for the log. */
  readonly limited: readonly Id<'Rule'>[];
}

/** A rule whose pattern the engine refuses, so it never matches. */
export interface UnusableRule {
  readonly ruleId: Id<'Rule'>;
  readonly failure: PatternFailure;
}

/** A set of rules ready to run on many lines. */
export interface RuleEngine {
  evaluate(line: RuleLine): RuleOutcome;
  readonly unusable: readonly UnusableRule[];
}

/** A line with the description folded once, however many conditions read it. */
interface PreparedLine extends RuleLine {
  readonly folded: string;
}

/** Tells whether a line fits; null when the line is too long to say. */
type Test = (line: PreparedLine) => boolean | null;

/** A condition's test, or why its pattern cannot be used. */
type PreparedTest = Result<Test, PatternFailure>;

/** A rule ready to run. */
interface PreparedRule {
  readonly rule: Rule;
  readonly tests: readonly Test[];
}

const NO_MATCH: RuleOutcome = { match: null, limited: [] };

/**
 * Prepare rules to run: put them in order and compile their patterns once.
 * @param rules - Every rule, in any order. Disabled ones are left out.
 * @returns The engine.
 */
export function createRuleEngine(rules: readonly Rule[]): RuleEngine {
  const usable: PreparedRule[] = [];
  const unusable: UnusableRule[] = [];
  for (const rule of orderRules(rules.filter((each) => !each.isDisabled))) {
    const tests: Test[] = [];
    let failure: PatternFailure | null = null;
    for (const condition of rule.conditions) {
      const test = prepare(condition);
      if (test.ok) {
        tests.push(test.value);
      } else {
        failure ??= test.error;
      }
    }
    if (failure === null) {
      usable.push({ rule, tests });
    } else {
      unusable.push({ ruleId: rule.id, failure });
    }
  }
  return { evaluate: (line) => evaluate(usable, line), unusable };
}

/**
 * @param rules - The rules in the order they are tried.
 * @param line - The line.
 * @returns The first rule that fits, unless the category was set by hand.
 */
function evaluate(rules: readonly PreparedRule[], line: RuleLine): RuleOutcome {
  if (line.setBy === CATEGORY_SET_BY.manual) {
    return NO_MATCH;
  }
  const prepared = { ...line, folded: foldHeader(line.description) };
  const limited: Id<'Rule'>[] = [];
  for (const { rule, tests } of rules) {
    if (rule.profileId !== null && rule.profileId !== line.profileId) {
      continue;
    }
    const isFit = fits(tests, prepared);
    if (isFit === true) {
      return { match: { ruleId: rule.id, categoryId: rule.categoryId }, limited };
    }
    if (isFit === null) {
      limited.push(rule.id);
    }
  }
  return { match: null, limited };
}

/**
 * @param tests - A rule's tests.
 * @param line - The line.
 * @returns True when all pass, false when one fails, null when only a pattern could not tell.
 */
function fits(tests: readonly Test[], line: PreparedLine): boolean | null {
  let result: boolean | null = true;
  for (const test of tests) {
    const passed = test(line);
    if (passed === false) {
      return false;
    }
    result = passed === null ? null : result;
  }
  return result;
}

/** How each way of comparing text is prepared. */
const TEXT_TESTS: Readonly<Record<TextMatch, (text: string) => PreparedTest>> = {
  [TEXT_MATCH.contains]: (text) => {
    const wanted = foldHeader(text);
    return ok(({ folded }) => folded.includes(wanted));
  },
  [TEXT_MATCH.startsWith]: (text) => {
    const wanted = foldHeader(text);
    return ok(({ folded }) => folded.startsWith(wanted));
  },
  [TEXT_MATCH.exact]: (text) => {
    const wanted = foldHeader(text);
    return ok(({ folded }) => folded === wanted);
  },
  [TEXT_MATCH.pattern]: (text) => {
    const pattern = compilePattern(text);
    return pattern.ok ? ok(({ description }) => pattern.value.matches(description)) : pattern;
  },
};

/** How each kind of condition is prepared. */
const CONDITION_TESTS: {
  readonly [K in ConditionKind]: (condition: ConditionOf<K>) => PreparedTest;
} = {
  [CONDITION_KIND.description]: ({ match, text }) => TEXT_TESTS[match](text),
  [CONDITION_KIND.amount]: ({ min, max }) =>
    ok(({ amount }) => (min === null || amount >= min) && (max === null || amount <= max)),
  [CONDITION_KIND.account]: (condition) => ok((line) => line.accountId === condition.accountId),
  [CONDITION_KIND.field]: (condition) => {
    const [column, value] = [foldHeader(condition.column), foldHeader(condition.value)];
    return ok(({ fields }) => foldHeader(fields.get(column) ?? '') === value);
  },
};

/**
 * Prepare one condition.
 * @param condition - The condition.
 * @returns Its test, or why its pattern cannot be used.
 */
function prepare<K extends ConditionKind>(condition: ConditionOf<K>): PreparedTest {
  return CONDITION_TESTS[condition.kind](condition);
}
