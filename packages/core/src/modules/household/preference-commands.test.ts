// ------------------------------
// preference-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { contextWith, refusal, run } from '#tests/support/run-command.js';
import { createBudget } from '../../budget/create-budget.js';
import { applyCommand } from '../../commands/apply-command.js';
import { applyChangeSet, invertChangeSet } from '../../commands/change-set.js';
import { fixedClock } from '../../domain/clock.js';
import { localDate } from '../../domain/local-date.js';
import { unwrapResult } from '../../support/result.js';
import {
  DEFAULT_HOUSEHOLD_PREFERENCES,
  isTransferWindow,
  MAX_TRANSFER_WINDOW_DAYS,
} from './household-preferences.js';
import { PREFERENCE_COMMAND, PREFERENCE_FAILURE } from './preference-commands.js';
import { SHIPPED_REGISTRY } from '../../startup.js';

const empty = createBudget('Household 2027', fixedClock(localDate('2026-11-01')));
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
