// ------------------------------
// rule-engine.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { id } from '../../../domain/id.js';
import { money } from '../../../domain/money.js';
import { CATEGORY_SET_BY } from '../transaction.js';
import { MAX_PATTERN_TEXT, PATTERN_FAILURE } from './pattern.js';
import { createRuleEngine, type RuleLine } from './rule-engine.js';
import { CONDITION_KIND, TEXT_MATCH, type RuleCondition } from './rule.js';
import {
  describedAs,
  INVENTED_DESCRIPTIONS,
  inventedCategoryId,
  inventedRule,
  inventedRuleId,
  inventedRuleLine,
} from '#tests/support/invented-rules.js';

const { contains, startsWith, exact, pattern } = TEXT_MATCH;
const between = (min: number | null, max: number | null): RuleCondition => ({
  kind: CONDITION_KIND.amount,
  min: min === null ? null : money(min),
  max: max === null ? null : money(max),
});
const onAccount = (n: number): RuleCondition => ({
  kind: CONDITION_KIND.account,
  accountId: id(`aaaaaaaa-0000-4000-8000-00000000000${String(n)}`),
});
const field = (column: string, value: string): RuleCondition => ({
  kind: CONDITION_KIND.field,
  column,
  value,
});
const fits = (condition: RuleCondition, line: Partial<RuleLine> = {}): boolean =>
  createRuleEngine([inventedRule(1, [condition])]).evaluate(inventedRuleLine(line)).match !== null;

describe('createRuleEngine', () => {
  describe('oneCondition', () => {
    it.each<[string, RuleCondition, RuleCondition]>([
      ['contains', describedAs('lane  grocer', contains), describedAs('bakery', contains)],
      ['startsWith', describedAs('maple', startsWith), describedAs('lane', startsWith)],
      ['exact', describedAs('Maple Lane Grocer #0142', exact), describedAs('maple lane', exact)],
      ['pattern', describedAs('grocer #\\d{4}$', pattern), describedAs('^grocer', pattern)],
      ['anExactAmount', between(-4210, -4210), between(4210, 4210)],
      ['aRange', between(-5000, -4210), between(-4209, 0)],
      ['aRangeWithNoLowerEnd', between(null, -4210), between(null, -4211)],
      ['aRangeWithNoUpperEnd', between(-4210, null), between(-4209, null)],
      ['account', onAccount(1), onAccount(2)],
      ['aProviderField', field('Merchant  Code', '5411'), field('Merchant code', '5812')],
      ['aFieldTheFileHas', field('merchant code', ' 5411 '), field('Branch', '5411')],
    ])('fitsOrNot', (_, matching, other) => {
      expect([fits(matching), fits(other)]).toEqual([true, false]);
    });

    it('findsAMerchantHoweverTheBankWritesIt', () => {
      const found = INVENTED_DESCRIPTIONS.filter((description) =>
        fits(describedAs('maple lane grocer'), { description }),
      );
      expect(found).toEqual(['MAPLE LANE GROCER #0142', 'Maple  Lane Grocer']);
    });
  });

  describe('severalConditions', () => {
    it('mustAllFit', () => {
      const rule = inventedRule(1, [describedAs('maple'), between(-5000, 0)]);
      const engine = createRuleEngine([rule]);
      expect(engine.evaluate(inventedRuleLine()).match).toEqual({
        ruleId: rule.id,
        categoryId: inventedCategoryId(1),
      });
      expect(engine.evaluate(inventedRuleLine({ amount: money(1) })).match).toBeNull();
    });
  });

  describe('overlappingRules', () => {
    it('giveTheLineToTheFirstInOrder', () => {
      const loose = inventedRule(1, [describedAs('maple')]);
      const strict = inventedRule(2, [describedAs('maple'), describedAs('grocer')]);
      const engine = createRuleEngine([loose, strict]);
      expect(engine.evaluate(inventedRuleLine()).match?.ruleId).toBe(strict.id);
      expect(engine.evaluate(inventedRuleLine({ description: 'maple park' })).match?.ruleId).toBe(
        loose.id,
      );
    });
  });

  describe('aProviderRule', () => {
    it('appliesOnlyToAccountsUsingItsProfile', () => {
      const engine = createRuleEngine([
        inventedRule(1, [describedAs('maple')], { profileId: 'maple-bank' }),
      ]);
      const matched = ['maple-bank', 'birch-credit', null].map(
        (profileId) => engine.evaluate(inventedRuleLine({ profileId })).match !== null,
      );
      expect(matched).toEqual([true, false, false]);
    });
  });

  describe('aDisabledRule', () => {
    it('neverMatchesAndIsNotReported', () => {
      const engine = createRuleEngine([
        inventedRule(1, [describedAs('[', pattern)], { isDisabled: true }),
        inventedRule(2, [describedAs('maple')], { isDisabled: true }),
      ]);
      expect(engine.unusable).toEqual([]);
      expect(engine.evaluate(inventedRuleLine()).match).toBeNull();
    });
  });

  describe('aLineCategorizedByHand', () => {
    it('isSkipped', () => {
      const engine = createRuleEngine([inventedRule(1, [describedAs('maple')])]);
      const matched = Object.values(CATEGORY_SET_BY).filter(
        (setBy) => engine.evaluate(inventedRuleLine({ setBy })).match !== null,
      );
      expect(matched).toEqual([CATEGORY_SET_BY.none, CATEGORY_SET_BY.rule]);
    });
  });

  describe('aPatternTheEngineRefuses', () => {
    it('isReportedByIdAndCodeAndTheOtherRulesStillRun', () => {
      const engine = createRuleEngine([
        inventedRule(1, [describedAs('maple'), describedAs('[', pattern)]),
        inventedRule(2, [describedAs('maple')]),
      ]);
      expect(engine.unusable).toEqual([
        { ruleId: inventedRuleId(1), failure: PATTERN_FAILURE.invalid },
      ]);
      expect(engine.evaluate(inventedRuleLine()).match?.ruleId).toBe(inventedRuleId(2));
    });
  });

  describe('aDescriptionTooLongForAPattern', () => {
    const description = `maple ${'x'.repeat(MAX_PATTERN_TEXT)}`;

    it('passesOverTheRuleAndNamesIt', () => {
      const engine = createRuleEngine([
        inventedRule(1, [describedAs('maple', pattern)]),
        inventedRule(2, [describedAs('maple')], { priority: 9 }),
      ]);
      expect(engine.evaluate(inventedRuleLine({ description }))).toEqual({
        match: { ruleId: inventedRuleId(2), categoryId: inventedCategoryId(2) },
        limited: [inventedRuleId(1)],
      });
    });

    it('doesNotNameARuleAnotherConditionRulesOut', () => {
      const engine = createRuleEngine([
        inventedRule(1, [describedAs('maple', pattern), describedAs('bakery')]),
      ]);
      expect(engine.evaluate(inventedRuleLine({ description })).limited).toEqual([]);
    });
  });
});
