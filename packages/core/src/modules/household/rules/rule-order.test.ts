// ------------------------------
// rule-order.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { id } from '../../../domain/id.js';
import { money } from '../../../domain/money.js';
import { createRuleEngine } from './rule-engine.js';
import { orderRules, shadowedRules } from './rule-order.js';
import { CONDITION_KIND, TEXT_MATCH, type Rule, type RuleCondition } from './rule.js';
import {
  describedAs,
  inventedRule,
  inventedRuleId,
  inventedRuleLine,
} from '#tests/support/invented-rules.js';

const PROFILES = ['maple-bank', 'birch-credit'] as const;
const accountId = (n: number): ReturnType<typeof id<'Account'>> =>
  id<'Account'>(`aaaaaaaa-0000-4000-8000-00000000000${String(n)}`);
const between = (min: number | null, max: number | null): RuleCondition => ({
  kind: CONDITION_KIND.amount,
  min: min === null ? null : money(min),
  max: max === null ? null : money(max),
});
const bankCategory = (category: string): RuleCondition => ({
  kind: CONDITION_KIND.merchantCategory,
  category,
});

// Few letters and values, so rules overlap often.
const words = fc.string({ unit: fc.constantFrom('a', 'B', ' '), minLength: 1, maxLength: 4 });
const text = words.filter((word) => word.trim() !== '');
const cents = fc.integer({ min: -3, max: 3 }).map(money);
const anyCondition: fc.Arbitrary<RuleCondition> = fc.oneof(
  fc.record({
    kind: fc.constant(CONDITION_KIND.description),
    match: fc.constantFrom(...Object.values(TEXT_MATCH)),
    text,
  }),
  fc.record({
    kind: fc.constant(CONDITION_KIND.amount),
    min: fc.option(cents),
    max: fc.option(cents),
  }),
  fc.record({
    kind: fc.constant(CONDITION_KIND.account),
    accountId: fc.constantFrom(accountId(1), accountId(2)),
  }),
);
const anyRules: fc.Arbitrary<Rule[]> = fc
  .array(
    fc.record({
      conditions: fc.array(anyCondition, { minLength: 1, maxLength: 3 }),
      profileId: fc.constantFrom(null, ...PROFILES),
      priority: fc.nat(2),
      isDisabled: fc.boolean(),
    }),
    { maxLength: 8 },
  )
  .map((rules) => rules.map((rule, n) => inventedRule(n, rule.conditions, rule)));

describe('orderRules', () => {
  const [one, two] = [[describedAs('a')], [describedAs('a'), describedAs('b')]];
  const idsOf = (rules: readonly Rule[]): readonly string[] =>
    orderRules(rules).map((rule) => rule.id);

  describe('aRuleWithMoreConditions', () => {
    it('comesFirstWhateverItsPriorityOrScope', () => {
      const few = inventedRule(1, one, { priority: 0, profileId: PROFILES[0] });
      const many = inventedRule(2, two, { priority: 9 });
      expect(idsOf([few, many])).toEqual([many.id, few.id]);
    });
  });

  describe('aProviderRuleWithAsManyConditions', () => {
    it('comesBeforeASharedOneWhateverItsPriority', () => {
      const shared = inventedRule(1, one, { priority: 0 });
      const provider = inventedRule(2, one, { priority: 9, profileId: PROFILES[0] });
      expect(idsOf([shared, provider])).toEqual([provider.id, shared.id]);
    });
  });

  describe('rulesThatTieOtherwise', () => {
    it('goByTheLowerPriorityNumber', () => {
      const second = inventedRule(1, one, { priority: 2 });
      const first = inventedRule(2, one, { priority: 1 });
      expect(idsOf([second, first])).toEqual([first.id, second.id]);
    });

    it('goByIdWhenThePriorityTiesToo', () => {
      const [a, b] = [inventedRule(1, one, { priority: 1 }), inventedRule(2, one, { priority: 1 })];
      expect(idsOf([b, a])).toEqual([a.id, b.id]);
    });
  });

  describe('anyRules', () => {
    it('haveOneOrderHoweverTheyAreListed', () => {
      const shuffled = anyRules.chain((rules) =>
        fc.tuple(
          fc.constant(rules),
          fc.shuffledSubarray(rules, { minLength: rules.length, maxLength: rules.length }),
        ),
      );
      fc.assert(
        fc.property(shuffled, ([rules, others]) => {
          expect(orderRules(others)).toEqual(orderRules(rules));
        }),
      );
    });
  });
});

describe('shadowedRules', () => {
  const shadowOf = (earlier: readonly RuleCondition[], later: readonly RuleCondition[]): boolean =>
    shadowedRules([inventedRule(1, earlier), inventedRule(2, later)]).get(inventedRuleId(2)) ===
    inventedRuleId(1);

  describe('aConditionTheEarlierRuleAlsoCovers', () => {
    it.each<[string, RuleCondition, RuleCondition]>([
      ['text inside the text', describedAs('lane'), describedAs('Maple  LANE')],
      [
        'a start of the start',
        describedAs('ma', TEXT_MATCH.startsWith),
        describedAs('maple', TEXT_MATCH.exact),
      ],
      [
        'the same exact text',
        describedAs('maple', TEXT_MATCH.exact),
        describedAs('MAPLE', TEXT_MATCH.exact),
      ],
      [
        'the same pattern',
        describedAs('^m', TEXT_MATCH.pattern),
        describedAs('^m', TEXT_MATCH.pattern),
      ],
      ['a wider range', between(-10, null), between(-5, 0)],
      [
        'the same account',
        { kind: CONDITION_KIND.account, accountId: accountId(1) },
        { kind: CONDITION_KIND.account, accountId: accountId(1) },
      ],
      ['the same bank category', bankCategory('Fuel'), bankCategory(' fuel')],
    ])('shadowsFor', (_, earlier, later) => {
      expect(shadowOf([earlier], [later])).toBe(true);
    });
  });

  describe('aConditionTheEarlierRuleDoesNotCover', () => {
    it.each<[string, RuleCondition, RuleCondition]>([
      ['longer text', describedAs('maple lane'), describedAs('lane')],
      [
        'a start against text anywhere',
        describedAs('ma', TEXT_MATCH.startsWith),
        describedAs('maple'),
      ],
      [
        'exact against a start',
        describedAs('ma', TEXT_MATCH.exact),
        describedAs('ma', TEXT_MATCH.startsWith),
      ],
      ['text against a pattern', describedAs('m'), describedAs('^m', TEXT_MATCH.pattern)],
      ['a pattern against text', describedAs('m', TEXT_MATCH.pattern), describedAs('m')],
      ['a narrower range', between(-5, 0), between(-10, null)],
      [
        'another account',
        { kind: CONDITION_KIND.account, accountId: accountId(1) },
        { kind: CONDITION_KIND.account, accountId: accountId(2) },
      ],
      ['another bank category', bankCategory('5411'), bankCategory('5812')],
      ['another kind', describedAs('a'), between(0, 0)],
    ])('doesNotShadowFor', (_, earlier, later) => {
      expect(shadowOf([earlier], [later])).toBe(false);
    });
  });

  describe('aRuleOfAnotherScope', () => {
    const at = (n: number, profileId: string | null, more: Partial<Rule> = {}): Rule =>
      inventedRule(n, [describedAs('a')], { profileId, ...more });

    it('isNotShadowedByAProviderRuleForFewerAccounts', () => {
      expect(shadowedRules([at(1, PROFILES[0]), at(2, null)]).size).toBe(0);
      expect(shadowedRules([at(1, PROFILES[0]), at(2, PROFILES[1])]).size).toBe(0);
    });

    it('neitherShadowsNorIsShadowedWhenDisabled', () => {
      expect(shadowedRules([at(1, null, { isDisabled: true }), at(2, null)]).size).toBe(0);
      expect(shadowedRules([at(1, null), at(2, null, { isDisabled: true })]).size).toBe(0);
    });
  });

  describe('anyRules', () => {
    it('neverIncludeOneThatWinsALine', () => {
      const anyLine = fc.record({
        description: fc.string({ unit: fc.constantFrom('a', 'b', ' '), maxLength: 6 }),
        amount: cents,
        accountId: fc.constantFrom(accountId(1), accountId(2)),
        profileId: fc.constantFrom(null, ...PROFILES),
      });
      fc.assert(
        fc.property(anyRules, fc.array(anyLine, { maxLength: 10 }), (rules, lines) => {
          const shadowed = shadowedRules(rules);
          const engine = createRuleEngine(rules);
          for (const line of lines) {
            const winner = engine.evaluate(inventedRuleLine(line)).match;
            expect(winner !== null && shadowed.has(winner.ruleId)).toBe(false);
          }
        }),
        { numRuns: 500 },
      );
    });
  });
});
