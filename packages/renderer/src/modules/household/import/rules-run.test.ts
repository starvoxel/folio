// ------------------------------
// rules-run.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { money, localDate, type RuleRow } from '@folio/core';
import { FILE_EVENT_KIND, RULE_SKIP_REASON, type FileEvent } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import { BANK_ACCOUNT, CATEGORIZED_BUDGET, CATEGORY } from '#tests/support/categorized-budget.js';
import { describedAs, inventedRule, inventedRuleId } from '#tests/support/invented-rules.js';
import { TEXT_MATCH } from '../../../../../core/src/modules/household/rules/rule.js';
import { loggedRulesSeam } from './rules-run.js';

const ROW: RuleRow = {
  accountId: BANK_ACCOUNT.eq,
  date: localDate('2026-12-20'),
  description: 'MAPLE LANE GROCER',
  amount: money(-4_210),
  profileId: 'eq-bank',
  merchantCategory: null,
};
const { groceries } = CATEGORY;
const model = {
  ...CATEGORIZED_BUDGET,
  rules: [
    inventedRule(1, [describedAs('maple')], { categoryId: groceries }),
    inventedRule(2, [describedAs('^ferry', TEXT_MATCH.pattern)], { categoryId: groceries }),
    inventedRule(3, [describedAs('(', TEXT_MATCH.pattern)], { categoryId: groceries }),
  ],
};

describe('loggedRulesSeam', () => {
  describe('rowsOfAnImport', () => {
    it('getTheirRuleAndOnlyCountsAndRuleIdsAreLogged', () => {
      const logged: FileEvent[] = [];
      const seam = loggedRulesSeam(model, (event) => logged.push(event));
      const long = { ...ROW, description: 'x'.repeat(501) };
      expect(seam.suggestCategories([ROW, long, long])).toEqual([
        { ruleId: inventedRuleId(1), categoryId: groceries },
        null,
        null,
      ]);
      expect(logged).toEqual([
        {
          kind: FILE_EVENT_KIND.rulesRun,
          rows: 3,
          categorized: 1,
          milliseconds: expect.any(Number) as number,
        },
        {
          kind: FILE_EVENT_KIND.ruleSkipped,
          id: inventedRuleId(2),
          reason: RULE_SKIP_REASON.tooLong,
        },
        {
          kind: FILE_EVENT_KIND.ruleSkipped,
          id: inventedRuleId(3),
          reason: RULE_SKIP_REASON.unusable,
        },
      ]);
    });
  });

  describe('aRunThatFails', () => {
    it('isLoggedAndSuggestsNothing', () => {
      const logged: FileEvent[] = [];
      const seam = loggedRulesSeam(
        model,
        (event) => logged.push(event),
        () => {
          throw new Error('Broken');
        },
      );
      expect(seam.suggestCategories([ROW, ROW])).toEqual([null, null]);
      expect(logged).toEqual([{ kind: FILE_EVENT_KIND.rulesRunFailed }]);
    });
  });
});
