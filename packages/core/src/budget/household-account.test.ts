// ------------------------------
// household-account.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { ACCOUNT_TYPES } from './account.js';
import { accountDefaults } from './household-account.js';

describe('accountDefaults', () => {
  describe('everyTypeWithADefault', () => {
    it('hasNoTreatmentWhenIncludedAndOneWhenExcluded', () => {
      for (const type of ACCOUNT_TYPES) {
        const defaults = accountDefaults(type);
        if (defaults !== null) {
          expect(defaults.transferTreatment === 'notApplicable').toBe(defaults.includeInAnalysis);
        }
      }
    });
  });

  describe('theOtherType', () => {
    it('hasNoDefaultSoItIsAskedAtAddTime', () => {
      expect(ACCOUNT_TYPES.filter((type) => accountDefaults(type) === null)).toEqual(['other']);
    });
  });

  describe('everyType', () => {
    it('hasNoDefaultThatSavesTowardAnInvestment', () => {
      for (const type of ACCOUNT_TYPES) {
        expect(accountDefaults(type)?.transferTreatment).not.toBe('savings');
      }
    });
  });
});
