// ------------------------------
// account-settings.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  BUNDLED_PROFILES,
  createBudget,
  fixedClock,
  id,
  localDate,
  type BudgetModel,
  type HouseholdAccount,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { describe, expect, it } from 'vitest';

import type { AccountInput } from '../../setup/setup-draft.js';
import { HOUSEHOLD_FACTS, settledSettings } from './account-settings.js';
import { HOUSEHOLD_TEXT, TREATMENT_LABEL } from './messages.js';

const ACCOUNT = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
const input: AccountInput = {
  name: 'Travel card',
  type: 'other',
  balanceText: '',
  household: { provider: ' Maple Bank ', includeInAnalysis: false, transferTreatment: 'savings' },
};
const empty = createBudget('Home', fixedClock(localDate('2026-12-24')), SHIPPED_REGISTRY);
const factsOf = (model: BudgetModel): readonly string[] =>
  HOUSEHOLD_FACTS.map((fact) => fact.valueOf(model, ACCOUNT));
const settings: HouseholdAccount = {
  id: ACCOUNT,
  provider: null,
  includeInAnalysis: true,
  transferTreatment: 'notApplicable',
  importOrder: null,
};

describe('HOUSEHOLD_FACTS', () => {
  describe('anAccountWithSettings', () => {
    it('writesEachSetting', () => {
      expect(factsOf({ ...empty, householdAccounts: [settings] })).toEqual([
        HOUSEHOLD_TEXT.noProvider,
        HOUSEHOLD_TEXT.included,
        TREATMENT_LABEL.notApplicable,
      ]);
    });
  });

  describe('aProviderSetByAnImport', () => {
    it('isShownByTheProfilesName', () => {
      const [profile] = BUNDLED_PROFILES;
      const provider = profile?.id ?? null;
      const facts = factsOf({ ...empty, householdAccounts: [{ ...settings, provider }] });
      expect(facts[0]).toBe(profile?.name);
    });
  });

  describe('anAccountWithoutSettings', () => {
    it('saysEachFactNeedsAChoice', () => {
      expect(new Set(factsOf(empty))).toEqual(new Set([HOUSEHOLD_TEXT.needsChoice]));
    });
  });
});

describe('settledSettings', () => {
  describe('anOtherAccount', () => {
    it('keepsTheTrimmedProviderAndTheChoice', () => {
      expect(settledSettings(input)).toEqual({
        household: {
          provider: 'Maple Bank',
          includeInAnalysis: false,
          transferTreatment: 'savings',
        },
      });
    });
  });

  describe('aTypeThatHasADefault', () => {
    it('dropsAChoiceMadeForAnotherType', () => {
      expect(settledSettings({ ...input, type: 'savings' })).toEqual({
        household: { provider: 'Maple Bank' },
      });
    });
  });

  describe('aBlankProvider', () => {
    it('isLeftOut', () => {
      expect(settledSettings({ ...input, type: 'savings', household: { provider: ' ' } })).toEqual({
        household: {},
      });
    });
  });
});
