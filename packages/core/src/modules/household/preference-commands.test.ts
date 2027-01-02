// ------------------------------
// preference-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { OWN_PROFILE, SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { describedAs, inventedRule, inventedRuleId } from '#tests/support/invented-rules.js';
import { contextWith, refusal, run } from '#tests/support/run-command.js';
import { createBudget } from '../../budget/create-budget.js';
import type { BudgetModel } from '../../budget/model.js';
import { applyCommand } from '../../commands/apply-command.js';
import { applyChangeSet, invertChangeSet } from '../../commands/change-set.js';
import { COMMAND_KIND } from '../../commands/command-kind.js';
import type { Command } from '../../commands/command.js';
import { fixedClock } from '../../domain/clock.js';
import { id } from '../../domain/id.js';
import { localDate } from '../../domain/local-date.js';
import { unwrapResult } from '../../support/result.js';
import {
  DEFAULT_HOUSEHOLD_PREFERENCES,
  DEFAULT_PENDING_DAYS,
  isTransferWindow,
  MAX_PENDING_DAYS,
  MAX_TRANSFER_WINDOW_DAYS,
} from './household-preferences.js';
import { BUNDLED_PROFILES } from './import/bundled-profiles.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS } from './import/suspicious-checks.js';
import { PREFERENCE_COMMAND, PREFERENCE_FAILURE } from './preference-commands.js';
import { SHIPPED_REGISTRY } from '../../startup.js';

const empty = createBudget('Household 2027', fixedClock(localDate('2026-11-01')), SHIPPED_REGISTRY);
const setWindow = (days: number): Parameters<typeof run>[1] => ({
  kind: PREFERENCE_COMMAND.setTransferWindow,
  days,
});

describe('setTransferWindow', () => {
  describe('aNewBudget', () => {
    it('startsWithTheDefaultsWhichTheCommandWouldAccept', () => {
      expect(empty.householdPreferences).toEqual(DEFAULT_HOUSEHOLD_PREFERENCES);
      expect(isTransferWindow(DEFAULT_HOUSEHOLD_PREFERENCES.transferWindowDays)).toBe(true);
    });
  });

  describe('aWholeNumberInRange', () => {
    it('isKept', () => {
      for (const days of [0, MAX_TRANSFER_WINDOW_DAYS]) {
        expect(run(empty, setWindow(days)).householdPreferences.transferWindowDays).toBe(days);
      }
    });

    it('isUndoneToTheEarlierWindow', () => {
      const { model, changeSet } = unwrapResult(applyCommand(empty, setWindow(9), contextWith()));
      expect(applyChangeSet(model, invertChangeSet(changeSet), SHIPPED_REGISTRY)).toEqual(empty);
    });
  });

  describe('anythingElse', () => {
    it('isRefused', () => {
      for (const days of [-1, 2.5, MAX_TRANSFER_WINDOW_DAYS + 1, Number.NaN]) {
        expect(refusal(empty, setWindow(days))).toEqual({
          code: PREFERENCE_FAILURE.transferWindowOutOfRange,
        });
      }
    });
  });
});

const setPendingDays = (
  matchDays: number,
  waitDays: number,
  clearDays: number | null = null,
): Command => ({
  kind: PREFERENCE_COMMAND.setPendingDays,
  matchDays,
  waitDays,
  clearDays,
});

describe('setPendingDays', () => {
  describe('wholeNumbersInRange', () => {
    it('areKeptApartAndUndone', () => {
      const command = setPendingDays(0, MAX_PENDING_DAYS, 7);
      const { model, changeSet } = unwrapResult(applyCommand(empty, command, contextWith()));
      expect(model.householdPreferences).toMatchObject({
        pendingMatchDays: 0,
        pendingWaitDays: MAX_PENDING_DAYS,
        pendingClearDays: 7,
      });
      expect(applyChangeSet(model, invertChangeSet(changeSet), SHIPPED_REGISTRY)).toEqual(empty);
    });
  });

  describe('noClearingTime', () => {
    it('turnsClearingOff', () => {
      const { model } = unwrapResult(applyCommand(empty, setPendingDays(1, 1), contextWith()));
      expect(model.householdPreferences.pendingClearDays).toBeNull();
    });
  });

  describe('anyOneOutOfRange', () => {
    it('refusesAll', () => {
      for (const days of [-1, 2.5, MAX_PENDING_DAYS + 1, Number.NaN]) {
        for (const command of [
          setPendingDays(days, DEFAULT_PENDING_DAYS),
          setPendingDays(DEFAULT_PENDING_DAYS, days),
          setPendingDays(DEFAULT_PENDING_DAYS, DEFAULT_PENDING_DAYS, days),
        ]) {
          expect(refusal(empty, command)).toEqual({
            code: PREFERENCE_FAILURE.pendingDaysOutOfRange,
          });
        }
      }
    });
  });
});

const setThresholds = (repeatCount: number): Command => ({
  kind: PREFERENCE_COMMAND.setSuspiciousThresholds,
  thresholds: { ...DEFAULT_SUSPICIOUS_THRESHOLDS, repeatCount },
});

describe('setSuspiciousThresholds', () => {
  describe('thresholdsThatCanBeUsed', () => {
    it('areKept', () => {
      const { suspiciousThresholds } = run(empty, setThresholds(5)).householdPreferences;
      expect(suspiciousThresholds.repeatCount).toBe(5);
    });
  });

  describe('oneOutOfRange', () => {
    it('refusesThemAll', () => {
      expect(refusal(empty, setThresholds(0))).toEqual({
        code: PREFERENCE_FAILURE.thresholdOutOfRange,
      });
    });
  });
});

const save = (profile: typeof OWN_PROFILE): Command => ({
  kind: PREFERENCE_COMMAND.saveProviderProfile,
  profile,
});
const withProfile = run(empty, save(OWN_PROFILE));

/**
 * @param model - A budget.
 * @param provider - What the new account says its provider is.
 * @returns The budget with one more account.
 */
function accountWith(model: BudgetModel, provider: string): BudgetModel {
  const index = model.accounts.length;
  return run(model, {
    kind: COMMAND_KIND.addAccount,
    id: id<'Account'>(`aaaaaaaa-0000-4000-8000-00000000000${String(index)}`),
    name: `Account ${String(index)}`,
    type: 'savings',
    household: { provider },
  });
}

describe('saveProviderProfile', () => {
  describe('aNewProfile', () => {
    it('isAdded', () => {
      expect(withProfile.householdPreferences.providerProfiles).toEqual([OWN_PROFILE]);
    });
  });

  describe('aProfileTheHouseholdHas', () => {
    it('isReplacedInPlace', () => {
      const second = { ...OWN_PROFILE, id: `${OWN_PROFILE.id}-2`, name: 'Second' };
      const renamed = { ...OWN_PROFILE, name: 'Renamed' };
      const after = run(run(withProfile, save(second)), save(renamed));
      expect(after.householdPreferences.providerProfiles).toEqual([renamed, second]);
    });
  });

  describe('aRename', () => {
    it('keepsTheAccountsThatNameTheProfileByHand', () => {
      const named = accountWith(withProfile, ` ${OWN_PROFILE.name.toUpperCase()} `);
      const renamed = run(named, save({ ...OWN_PROFILE, name: 'Renamed bank' }));
      expect(renamed.householdAccounts.map(({ provider }) => provider)).toEqual([OWN_PROFILE.id]);
    });
  });

  describe('takingTheAccountsOfTheOriginal', () => {
    it('movesThemToTheCopy', () => {
      const [original] = BUNDLED_PROFILES;
      const model = accountWith(empty, original?.id ?? '');
      const command = { ...save(OWN_PROFILE), takesAccountsOf: original?.id ?? '' };
      expect(run(model, command).householdAccounts[0]?.provider).toBe(OWN_PROFILE.id);
      expect(run(model, save(OWN_PROFILE)).householdAccounts[0]?.provider).toBe(original?.id);
    });
  });

  describe('aBuiltInProfilesNameOrId', () => {
    it('isTaken', () => {
      for (const { id: builtInId, name } of BUNDLED_PROFILES) {
        for (const taken of [builtInId, name.toUpperCase()]) {
          expect(refusal(empty, save({ ...OWN_PROFILE, name: taken }))).toEqual({
            code: PREFERENCE_FAILURE.profileNameTaken,
          });
        }
      }
    });
  });

  describe('aProfileThatCannotBeSaved', () => {
    it('isRefusedWithTheReason', () => {
      const refusals = [
        [SIGNED_PROFILE, PREFERENCE_FAILURE.builtInProfile],
        [{ ...OWN_PROFILE, name: ' ' }, PREFERENCE_FAILURE.invalidProfile],
        [
          { ...OWN_PROFILE, id: `${OWN_PROFILE.id}-2`, name: ` ${OWN_PROFILE.name.toUpperCase()}` },
          PREFERENCE_FAILURE.profileNameTaken,
        ],
      ] as const;
      for (const [profile, code] of refusals) {
        expect(refusal(withProfile, save(profile))).toEqual({ code });
      }
    });
  });
});

describe('deleteProviderProfile', () => {
  const remove = (profileId: string): Command => ({
    kind: PREFERENCE_COMMAND.deleteProviderProfile,
    id: profileId,
  });
  const providers = [OWN_PROFILE.id, OWN_PROFILE.name, SIGNED_PROFILE.id];
  const used = providers.reduce(accountWith, withProfile);

  describe('aProfileThatAccountsUse', () => {
    it('leavesThoseAccountsWithNoProviderAndTheOthersAlone', () => {
      const after = run(used, remove(OWN_PROFILE.id));
      expect(after.householdPreferences.providerProfiles).toEqual([]);
      expect(after.householdAccounts.map((account) => account.provider)).toEqual([
        null,
        null,
        SIGNED_PROFILE.id,
      ]);
    });

    it('takesItsRulesWithItAndIsUndoneAsOneStep', () => {
      const conditions = [describedAs('grocer')];
      const ofProfile = { profileId: OWN_PROFILE.id };
      const withRules = {
        ...used,
        rules: [
          inventedRule(1, conditions, ofProfile),
          inventedRule(2, conditions),
          inventedRule(3, conditions, ofProfile),
          inventedRule(4, conditions, ofProfile),
        ],
      };
      const { model, changeSet } = unwrapResult(
        applyCommand(withRules, remove(OWN_PROFILE.id), contextWith()),
      );
      expect(model.rules.map((rule) => rule.id)).toEqual([inventedRuleId(2)]);
      expect(applyChangeSet(model, invertChangeSet(changeSet), SHIPPED_REGISTRY)).toEqual(
        withRules,
      );
    });
  });

  describe('aBuiltInOrUnknownProfile', () => {
    it('isRefused', () => {
      expect(refusal(used, remove(SIGNED_PROFILE.id))).toEqual({
        code: PREFERENCE_FAILURE.unknownProfile,
      });
    });
  });
});
