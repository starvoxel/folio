// ------------------------------
// rule-schema.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { id } from '../../../domain/id.js';
import { money } from '../../../domain/money.js';
import { CONDITION_KIND, TEXT_MATCH, type RuleCondition } from './rule.js';
import { MAX_CONDITION_TEXT, MAX_CONDITIONS, ruleSchema } from './rule-schema.js';
import { describedAs, inventedRule } from '#tests/support/invented-rules.js';

const amount = (min: number | null, max: number | null): RuleCondition => ({
  kind: CONDITION_KIND.amount,
  min: min === null ? null : money(min),
  max: max === null ? null : money(max),
});

const field = (column: string, value: string): RuleCondition => ({
  kind: CONDITION_KIND.field,
  column,
  value,
});

const isAccepted = (value: unknown): boolean => ruleSchema.safeParse(value).success;

describe('ruleSchema', () => {
  describe('aRuleWithEveryKindOfCondition', () => {
    it('comesBackUnchanged', () => {
      const rule = inventedRule(
        1,
        [
          describedAs(' grocer '),
          describedAs('^maple', TEXT_MATCH.pattern),
          amount(-5000, null),
          { kind: CONDITION_KIND.account, accountId: id('aaaaaaaa-0000-4000-8000-000000000001') },
          field('Merchant code', '5411'),
        ],
        { profileId: 'maple-bank' },
      );
      expect(ruleSchema.parse(rule)).toEqual(rule);
    });
  });

  describe('aPatternTheEngineRefuses', () => {
    it('isReadSoTheRestOfTheBudgetOpens', () => {
      expect(isAccepted(inventedRule(1, [describedAs('[', TEXT_MATCH.pattern)]))).toBe(true);
    });
  });

  describe('conditions', () => {
    it.each([
      ['none', []],
      ['a repeat', [describedAs('a'), describedAs('a')]],
      ['a repeat but for case and spaces', [describedAs('a b'), describedAs(' A  b')]],
      ['a repeated field', [field('MCC', '5411'), field('mcc', ' 5411')]],
      ['blank text', [describedAs('  ')]],
      ['text over the limit', [describedAs('a'.repeat(MAX_CONDITION_TEXT + 1))]],
      ['an amount with no end', [amount(null, null)]],
      ['a range the wrong way round', [amount(2, 1)]],
      ['too many', Array.from({ length: MAX_CONDITIONS + 1 }, (_, n) => describedAs(`t${n}`))],
    ])('areRefusedFor', (_, conditions) => {
      expect(isAccepted(inventedRule(1, conditions))).toBe(false);
    });

    it('canBeAnExactAmountOrHaveOneEnd', () => {
      for (const range of [amount(-5, -5), amount(null, 0), amount(0, null)]) {
        expect(isAccepted(inventedRule(1, [range]))).toBe(true);
      }
    });
  });

  describe('patternsThatDifferInCase', () => {
    it('areTwoConditionsSinceCaseCanChangeTheirMeaning', () => {
      const conditions = ['\\d', '\\D'].map((text) => describedAs(text, TEXT_MATCH.pattern));
      expect(isAccepted(inventedRule(1, conditions))).toBe(true);
    });
  });

  describe('aBadPriority', () => {
    it('isRefused', () => {
      for (const priority of [-1, 0.5]) {
        expect(isAccepted(inventedRule(1, [describedAs('a')], { priority }))).toBe(false);
      }
    });
  });
});
