// ------------------------------
// pending-days-section.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { DEFAULT_HOUSEHOLD_PREFERENCES, MAX_PENDING_DAYS } from '@folio/core';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { importBudget } from '#tests/support/import-budget.js';
import { click, showSection, type } from '#tests/support/show-section.js';
import { testIds } from '../../../app/test-ids.js';
import { PendingDaysSection } from './pending-days-section.js';
import { PENDING_DAYS_TEXT } from './settings-messages.js';

const ids = testIds.settings.pending;

afterEach(cleanup);

describe('PendingDaysSection', () => {
  describe('twoNumbersInRange', () => {
    it('areSavedApartAndResetTogether', () => {
      const model = showSection(PendingDaysSection, importBudget(), () => 'unused');
      type(ids.match, '3');
      type(ids.wait, '30');
      click(ids.save);
      expect(model().householdPreferences).toMatchObject({
        pendingMatchDays: 3,
        pendingWaitDays: 30,
      });
      expect(screen.getByTestId(ids.saved).textContent).toBe(PENDING_DAYS_TEXT.saved);
      click(ids.reset);
      expect(model().householdPreferences).toEqual(DEFAULT_HOUSEHOLD_PREFERENCES);
    });
  });

  describe('oneThatCannotBeUsed', () => {
    it('isExplainedUnderItsFieldAndSavesNothing', () => {
      const budget = importBudget();
      const model = showSection(PendingDaysSection, budget, () => 'unused');
      for (const text of ['', '1.5', String(MAX_PENDING_DAYS + 1)]) {
        type(ids.wait, text);
        click(ids.save);
        expect(screen.getAllByText(PENDING_DAYS_TEXT.problem)).toHaveLength(1);
      }
      expect(model()).toBe(budget);
    });
  });
});
