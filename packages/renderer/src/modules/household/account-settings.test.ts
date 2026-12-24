// ------------------------------
// account-settings.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  createBudget,
  fixedClock,
  id,
  localDate,
  type BudgetModel,
  type HouseholdAccount,
} from '@folio/core';
import { describe, expect, it } from 'vitest';

import type { DraftAccount } from '../../setup/setup-draft.js';
import { HOUSEHOLD_FACTS, householdInputOf, providerOf } from './account-settings.js';
import { HOUSEHOLD_TEXT, TREATMENT_LABEL } from './messages.js';

const ACCOUNT = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
const account: DraftAccount = {
  id: ACCOUNT,
  name: 'Travel card',
  type: 'other',
  startingBalance: null,
  household: { provider: ' Maple Bank ', includeInAnalysis: false },
};
const empty = createBudget('Home', fixedClock(localDate('2026-12-24')));
const factsOf = (model: BudgetModel): readonly string[] =>
  HOUSEHOLD_FACTS.map((fact) => fact.valueOf(model, ACCOUNT));
const settings: HouseholdAccount = {
  id: ACCOUNT,
  provider: null,
  includeInAnalysis: true,
  transferTreatment: 'notApplicable',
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

  describe('anAccountWithoutSettings', () => {
    it('saysEachFactIsNotTracked', () => {
      expect(new Set(factsOf(empty))).toEqual(new Set([HOUSEHOLD_TEXT.notTracked]));
    });
  });
});

describe('householdInputOf', () => {
  describe('theModuleOn', () => {
    it('sendsTheTrimmedProviderAndTheChoice', () => {
      expect(householdInputOf(account, true)).toEqual({
        household: { provider: 'Maple Bank', includeInAnalysis: false },
      });
    });

    it('sendsNoChoiceForATypeThatHasADefault', () => {
      expect(householdInputOf({ ...account, type: 'savings' }, true)).toEqual({
        household: { provider: 'Maple Bank' },
      });
    });
  });

  describe('theModuleOff', () => {
    it('sendsNoSettings', () => {
      expect(householdInputOf(account, false)).toEqual({ household: null });
    });
  });
});

describe('providerOf', () => {
  describe('aBlankProvider', () => {
    it('isNone', () => {
      expect(providerOf({ ...account, household: { provider: ' ' } })).toBeNull();
    });
  });
});
