// ------------------------------
// register.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Registers the household module's user interface: the categories screen, its fields in the account
 * form, its facts on the Accounts page, the import dialog, the Transactions page and its settings.
 */

import { CATEGORY_COMMAND, HOUSEHOLD_MODULE } from '@folio/core';

import type { UiModule } from '../../module-host/ui-module-host.js';
import { SETUP_STEP_ID } from '../../setup/setup-draft.js';
import { AnalysisField, analysisProblem, ProviderField } from './account-fields.js';
import { HOUSEHOLD_FACTS, settledSettings } from './account-settings.js';
import { CategoriesStep } from './categories-step.js';
import { ImportLauncher } from './import/import-launcher.js';
import { HOUSEHOLD_TEXT } from './messages.js';
import { ProfilesSection } from './settings/profiles-section.js';
import { ThresholdsSection } from './settings/thresholds-section.js';
import { TransferWindowSection } from './settings/transfer-window-section.js';
import { CATEGORIES_STEP, chosenCategories, NO_CATEGORIES } from './setup-categories.js';
import { TransactionsPage } from './transactions-page.js';
import { transferRefusalEvent } from './transfer-refusal.js';

/** The household module's user interface. */
export const householdUi: UiModule = {
  name: HOUSEHOLD_MODULE,
  label: HOUSEHOLD_TEXT.label,
  register: (host) => {
    host.addSetupScreen({
      id: CATEGORIES_STEP,
      title: HOUSEHOLD_TEXT.categoriesTitle,
      after: SETUP_STEP_ID.accounts,
      isRecorded: true,
      areRequirementsMet: () => true,
      component: CategoriesStep,
      commandsOf: (draft) => {
        const categories = chosenCategories(draft.household ?? NO_CATEGORIES);
        return categories.length === 0
          ? []
          : [{ kind: CATEGORY_COMMAND.applyTemplate, categories }];
      },
    });
    host.joinAccounts({
      Fields: ProviderField,
      Choices: AnalysisField,
      problemOf: analysisProblem,
      settledOf: settledSettings,
      noteOf: (account) => account.household?.provider ?? null,
      inputOf: (account, isOn) => ({ household: isOn ? (account.household ?? {}) : null }),
    });
    HOUSEHOLD_FACTS.forEach(host.addAccountFact);
    host.addDialog(ImportLauncher);
    host.addPage('transactions', TransactionsPage);
    host.addSettingsSection({ id: 'profiles', component: ProfilesSection });
    host.addSettingsSection({ id: 'thresholds', component: ThresholdsSection });
    host.addSettingsSection({ id: 'transfers', component: TransferWindowSection });
    host.logRefusals(transferRefusalEvent);
  },
};
