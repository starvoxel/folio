// ------------------------------
// thresholds-section.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { createBudget, DEFAULT_SUSPICIOUS_THRESHOLDS, fixedClock, localDate } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { run } from '#tests/support/run-command.js';
import { click, showSection, type } from '#tests/support/show-section.js';
import { testIds } from '../../../app/test-ids.js';
import { THRESHOLD_PROBLEM } from './settings-messages.js';
import { thresholdFields } from './threshold-form.js';
import { ThresholdsSection } from './thresholds-section.js';

const ids = testIds.settings;
const budget = createBudget('Plan', fixedClock(localDate('2026-12-24')), SHIPPED_REGISTRY);

afterEach(cleanup);

describe('ThresholdsSection', () => {
  const { thresholds } = ids;

  describe('aLimitChangedAndReset', () => {
    it('isKeptAndThenBackAtItsDefault', () => {
      const model = showSection(ThresholdsSection, budget, () => 'unused');
      const { repeatCount } = DEFAULT_SUSPICIOUS_THRESHOLDS;
      type(thresholds.field('repeatCount'), String(repeatCount + 2));
      click(thresholds.save);
      expect(model().householdPreferences.suspiciousThresholds.repeatCount).toBe(repeatCount + 2);
      expect(screen.getByTestId(thresholds.saved).textContent).not.toBe('');
      click(thresholds.reset);
      expect(model().householdPreferences.suspiciousThresholds).toEqual(
        DEFAULT_SUSPICIOUS_THRESHOLDS,
      );
      expect(screen.getByTestId(thresholds.field('repeatCount'))).toHaveProperty(
        'value',
        thresholdFields(DEFAULT_SUSPICIOUS_THRESHOLDS).repeatCount,
      );
    });
  });

  describe('aSaveThatIsUndone', () => {
    it('isNoLongerCalledSaved', () => {
      let model = budget;
      const section = (): ReactElement => (
        <ThresholdsSection
          model={model}
          ids={() => 'unused'}
          onCommand={(command) => {
            model = run(model, command);
            return null;
          }}
        />
      );
      const { rerender } = render(section());
      type(thresholds.field('repeatCount'), '7');
      click(thresholds.save);
      rerender(section());
      expect(screen.getByTestId(thresholds.saved).textContent).not.toBe('');
      model = budget;
      rerender(section());
      expect(screen.getByTestId(thresholds.saved).textContent).toBe('');
    });
  });

  describe('aLimitThatCannotBeUsed', () => {
    it('saysWhatToEnterAndSavesNothing', () => {
      const model = showSection(ThresholdsSection, budget, () => 'unused');
      type(thresholds.field('repeatCount'), '1');
      click(thresholds.save);
      expect(screen.getByText(THRESHOLD_PROBLEM.repeatCount)).toBeDefined();
      expect(model()).toBe(budget);
    });
  });
});
