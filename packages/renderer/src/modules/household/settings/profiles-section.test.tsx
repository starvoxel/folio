// ------------------------------
// profiles-section.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import {
  BUNDLED_PROFILES,
  COMMAND_KIND,
  createBudget,
  fixedClock,
  id,
  localDate,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { run } from '#tests/support/run-command.js';
import { click, showSection, type } from '#tests/support/show-section.js';
import { testIds } from '../../../app/test-ids.js';
import { PROFILE_PROBLEM } from './profile-form.js';
import { ProfilesSection } from './profiles-section.js';
import { PROFILE_PROBLEM_TEXT, PROFILE_TEXT } from './settings-messages.js';

const ids = testIds.settings;
const COPY_ID = 'cccccccc-0000-4000-8000-000000000001';
const [builtIn] = BUNDLED_PROFILES;
if (builtIn === undefined) {
  throw new Error('There is no built-in profile');
}
const budget = run(createBudget('Plan', fixedClock(localDate('2026-12-24')), SHIPPED_REGISTRY), {
  kind: COMMAND_KIND.addAccount,
  id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
  name: 'Everyday',
  type: 'chequing',
  household: { provider: `own-${COPY_ID}` },
});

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
      showSection(ProfilesSection, budget, () => COPY_ID);
      click(ids.profile.row(builtIn.id));
      expect(screen.getByRole('heading', { name: builtIn.name })).toBeDefined();
      expect(screen.getByTestId(ids.profile.copy)).toBeDefined();
      expect(screen.queryByTestId(ids.profile.edit)).toBeNull();
      expect(screen.queryByTestId(ids.profile.delete)).toBeNull();
    });
  });

  describe('aCopy', () => {
    it('isKeptOnlyOnceSaved', () => {
      const model = showSection(ProfilesSection, budget, () => COPY_ID);
      click(ids.profile.row(builtIn.id));
      click(ids.profile.copy);
      click(ids.profile.cancel);
      expect(model().householdPreferences.providerProfiles).toEqual([]);
      click(ids.profile.copy);
      type(ids.profile.field('name'), 'My bank');
      click(ids.profile.save);
      const copy = { ...builtIn, id: `own-${COPY_ID}`, name: 'My bank', copiedFrom: builtIn.id };
      expect(model().householdPreferences.providerProfiles).toEqual([copy]);
      expect(screen.getByRole('heading', { name: 'My bank' })).toBeDefined();
    });
  });

  describe('fieldsThatCannotBeUsed', () => {
    it('sayWhatToDoAndSaveNothing', () => {
      const model = showSection(ProfilesSection, budget, () => COPY_ID);
      click(ids.profile.row(builtIn.id));
      click(ids.profile.copy);
      type(ids.profile.field('columnNames'), '');
      click(ids.profile.save);
      expect(screen.getByText(PROFILE_PROBLEM_TEXT[PROFILE_PROBLEM.required])).toBeDefined();
      expect(screen.getByTestId(ids.profile.notSaved).textContent).toBe(PROFILE_TEXT.notSaved);
      expect(model()).toBe(budget);
    });
  });

  describe('aCopyOfAProfileThatAnAccountUses', () => {
    const using = {
      ...budget,
      householdAccounts: budget.householdAccounts.map((account) => ({
        ...account,
        provider: builtIn.id,
      })),
    };

    it('takesTheAccountOnlyWhenAsked', () => {
      const model = showSection(ProfilesSection, using, () => COPY_ID);
      copyBuiltIn();
      expect(model().householdAccounts[0]?.provider).toBe(builtIn.id);
      click(ids.profile.edit);
      click(ids.profile.takesAccounts);
      click(ids.profile.save);
      expect(model().householdAccounts[0]?.provider).toBe(`own-${COPY_ID}`);
    });
  });

  describe('anOwnProfileThatAnAccountUses', () => {
    it('asksBeforeDeletingAndClearsTheAccountsProvider', () => {
      const model = showSection(ProfilesSection, budget, () => COPY_ID);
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
