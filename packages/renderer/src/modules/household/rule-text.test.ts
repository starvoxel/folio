// ------------------------------
// rule-text.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { id, money } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { BANK_ACCOUNT, CATEGORIZED_BUDGET } from '#tests/support/categorized-budget.js';
import { describedAs, inventedRule } from '#tests/support/invented-rules.js';
import {
  CONDITION_KIND,
  TEXT_MATCH,
  type RuleCondition,
} from '../../../../core/src/modules/household/rules/rule.js';
import { ruleText } from './rule-text.js';

/**
 * @param conditions - The conditions of a rule.
 * @returns Its text.
 */
function textOf(...conditions: readonly RuleCondition[]): string {
  return ruleText(inventedRule(1, conditions), CATEGORIZED_BUDGET.accounts);
}

describe('ruleText', () => {
  describe('aDescriptionCondition', () => {
    it('quotesWhatItLooksFor', () => {
      expect(textOf(describedAs('grocer'))).toBe('“grocer”');
      expect(textOf(describedAs('grocer', TEXT_MATCH.startsWith))).toBe('starts with “grocer”');
      expect(textOf(describedAs('grocer', TEXT_MATCH.exact))).toBe('exactly “grocer”');
      expect(textOf(describedAs('^gro', TEXT_MATCH.pattern))).toBe('pattern ^gro');
    });
  });

  describe('anAmountCondition', () => {
    const amount = (min: number | null, max: number | null): string =>
      textOf({
        kind: CONDITION_KIND.amount,
        min: min === null ? null : money(min),
        max: max === null ? null : money(max),
      });

    it('saysTheAmountOrTheEndsItHas', () => {
      expect(amount(1_000, 1_000)).toBe('$10.00');
      expect(amount(1_000, 2_000)).toBe('$10.00 to $20.00');
      expect(amount(1_000, null)).toBe('$10.00 or more');
      expect(amount(null, 2_000)).toBe('$20.00 or less');
    });
  });

  describe('severalConditions', () => {
    it('areListedAndAnAccountNamed', () => {
      expect(
        textOf(
          describedAs('grocer'),
          { kind: CONDITION_KIND.merchantCategory, category: 'Fuel' },
          { kind: CONDITION_KIND.account, accountId: BANK_ACCOUNT.td },
        ),
      ).toBe('“grocer”, bank category “Fuel”, in Invented td');
    });
  });

  describe('anAccountThatIsGone', () => {
    it('isSaidToBe', () => {
      const accountId = id<'Account'>('aaaaaaaa-0000-4000-8000-0000000000ff');
      expect(textOf({ kind: CONDITION_KIND.account, accountId })).toBe('a deleted account');
    });
  });
});
