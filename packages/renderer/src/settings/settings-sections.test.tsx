// ------------------------------
// settings-sections.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  applyCommand,
  BUNDLED_PROFILES,
  COMMAND_KIND,
  createBudget,
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  fixedClock,
  id,
  localDate,
  SHIPPED_REGISTRY,
  type BudgetModel,
  type Command,
  type CommandContext,
} from '@folio/core';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { testIds } from '../app/test-ids.js';
import { ProfilesSection } from './profiles-section.js';
import { PROFILE_PROBLEM } from './profile-form.js';
import { PROFILE_PROBLEM_TEXT, PROFILE_TEXT, THRESHOLD_PROBLEM } from './settings-messages.js';
import type { BudgetSectionProps } from './settings-section.js';
import { thresholdFields } from './threshold-form.js';
import { ThresholdsSection } from './thresholds-section.js';

const ids = testIds.settings;
const ACCOUNT = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const COPY_ID = 'cccccccc-0000-4000-8000-000000000001';
const CONTEXT: CommandContext = {
  lockedMonths: [],
  modulesReferencing: () => [],
  registry: SHIPPED_REGISTRY,
};
const [builtIn] = BUNDLED_PROFILES;
if (builtIn === undefined) {
  throw new Error('There is no built-in profile');
}

/**
 * Apply a command to a model.
 * @param model - The model.
 * @param command - The command.
 * @returns The model after it.
 * @throws {Error} When it is refused, which is a mistake in the test.
 */
function after(model: BudgetModel, command: Command): BudgetModel {
  const applied = applyCommand(model, command, CONTEXT);
  if (!applied.ok) {
    throw new Error(`Refused: ${applied.error.code}`);
  }
  return applied.value.model;
}

const budget = after(createBudget('Plan', fixedClock(localDate('2026-12-24'))), {
  kind: COMMAND_KIND.addAccount,
  id: ACCOUNT,
  name: 'Everyday',
  type: 'chequing',
  household: { provider: `own-${COPY_ID}` },
});

/**
 * Show a section over a budget its commands change.
 * @param section - The section.
 * @returns A reader of the budget as it is now.
 */
function show(section: (props: BudgetSectionProps) => ReactElement): () => BudgetModel {
  const Section = section;
  let current = budget;
  const Host = (): ReactElement => {
    const [model, setModel] = useState(budget);
    return (
      <Section
        model={model}
        ids={() => COPY_ID}
        onCommand={(command) => {
          const applied = applyCommand(current, command, CONTEXT);
          if (!applied.ok) {
            return applied.error;
          }
          current = applied.value.model;
          setModel(current);
          return null;
        }}
      />
    );
  };
  render(<Host />);
  return () => current;
}

const click = (testId: string): void => {
  fireEvent.click(screen.getByTestId(testId));
};
const type = (testId: string, value: string): void => {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
};

/** Copy the first built-in profile and save the copy. */
function copyBuiltIn(): void {
  click(ids.profile.row(builtIn?.id ?? ''));
  click(ids.profile.copy);
  click(ids.profile.save);
}

afterEach(cleanup);

describe('ProfilesSection', () => {
  describe('aBuiltInProfile', () => {
    it('canBeViewedAndCopiedButNotChanged', () => {
      show(ProfilesSection);
      click(ids.profile.row(builtIn.id));
      expect(screen.getByRole('heading', { name: builtIn.name })).toBeDefined();
      expect(screen.getByTestId(ids.profile.copy)).toBeDefined();
      expect(screen.queryByTestId(ids.profile.edit)).toBeNull();
      expect(screen.queryByTestId(ids.profile.delete)).toBeNull();
    });
  });

  describe('aCopy', () => {
    it('isKeptOnlyOnceSaved', () => {
      const model = show(ProfilesSection);
      click(ids.profile.row(builtIn.id));
      click(ids.profile.copy);
      click(ids.profile.cancel);
      expect(model().householdPreferences.providerProfiles).toEqual([]);
      click(ids.profile.copy);
      type(ids.profile.field('name'), 'My bank');
      click(ids.profile.save);
      const copy = { ...builtIn, id: `own-${COPY_ID}`, name: 'My bank' };
      expect(model().householdPreferences.providerProfiles).toEqual([copy]);
      expect(screen.getByRole('heading', { name: 'My bank' })).toBeDefined();
    });
  });

  describe('fieldsThatCannotBeUsed', () => {
    it('sayWhatToDoAndSaveNothing', () => {
      const model = show(ProfilesSection);
      click(ids.profile.row(builtIn.id));
      click(ids.profile.copy);
      type(ids.profile.field('columnNames'), '');
      click(ids.profile.save);
      expect(screen.getByText(PROFILE_PROBLEM_TEXT[PROFILE_PROBLEM.required])).toBeDefined();
      expect(screen.getByTestId(ids.profile.notSaved).textContent).toBe(PROFILE_TEXT.notSaved);
      expect(model()).toBe(budget);
    });
  });

  describe('anOwnProfileThatAnAccountUses', () => {
    it('asksBeforeDeletingAndClearsTheAccountsProvider', () => {
      const model = show(ProfilesSection);
      copyBuiltIn();
      click(ids.profile.delete);
      const dialog = screen.getByTestId(testIds.dialog.deleteProfile);
      expect(within(dialog).getByText(PROFILE_TEXT.deleteUsed(1))).toBeDefined();
      expect(model().householdPreferences.providerProfiles).toHaveLength(1);
      click(`${testIds.dialog.deleteProfile}-confirm`);
      expect(model().householdPreferences.providerProfiles).toEqual([]);
      expect(model().householdAccounts[0]?.provider).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: PROFILE_TEXT.title }),
      );
    });
  });
});

describe('ThresholdsSection', () => {
  const { thresholds } = ids;

  describe('aLimitChangedAndReset', () => {
    it('isKeptAndThenBackAtItsDefault', () => {
      const model = show(ThresholdsSection);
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

  describe('aLimitThatCannotBeUsed', () => {
    it('saysWhatToEnterAndSavesNothing', () => {
      const model = show(ThresholdsSection);
      type(thresholds.field('repeatCount'), '1');
      click(thresholds.save);
      expect(screen.getByText(THRESHOLD_PROBLEM.repeatCount)).toBeDefined();
      expect(model()).toBe(budget);
    });
  });
});
