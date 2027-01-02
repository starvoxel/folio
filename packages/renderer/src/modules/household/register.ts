// ------------------------------
// register.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Registers the household module's user interface: its setup screens, its fields in the account
 * form, what it shows of an account on the Accounts page, the import dialog and its command, its
 * pages and its settings.
 */

import { CATEGORY_COMMAND, HOUSEHOLD_MODULE } from '@folio/core';

import { householdIds } from './test-ids.js';
import type { UiModule } from '../../module-host/ui-module-host.js';
import { SETUP_STEP_ID } from '../../setup/setup-draft.js';
import { AnalysisField, analysisProblem, ProviderField } from './account-fields.js';
import { HOUSEHOLD_FACTS, settledSettings } from './account-settings.js';
import { CategoriesStep } from './categories-step.js';
import { AccountTransactions } from './import/account-transactions.js';
import { ImportDropOverlay } from './import/import-drop-overlay.js';
import { ImportLauncher } from './import/import-launcher.js';
import { IMPORT_ENTRY_TEXT } from './import/import-messages.js';
import { openImport } from './import/import-request.js';
import { ImportStep } from './import/import-step.js';
import { HOUSEHOLD_TEXT } from './messages.js';
import { PendingDaysSection } from './settings/pending-days-section.js';
import { ProfilesSection } from './settings/profiles-section.js';
import { SettingsChoice } from './settings-choice.js';
import { ThresholdsSection } from './settings/thresholds-section.js';
import { TransferWindowSection } from './settings/transfer-window-section.js';
import { pendingRefusalEvent } from './pending-refusal.js';
import { CATEGORIES_STEP, chosenCategories, NO_CATEGORIES } from './setup-categories.js';
import { TransactionsPage } from './transactions-page.js';
import { transferRefusalEvent } from './transfer-refusal.js';

/** The id of the setup dialog's import screen, which a file records once it is finished. */
export const IMPORT_STEP = 'import';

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
    host.addSetupScreen({
      id: IMPORT_STEP,
      title: IMPORT_ENTRY_TEXT.setupTitle,
      after: SETUP_STEP_ID.accounts,
      isRecorded: true,
      areRequirementsMet: () => true,
      component: ImportStep,
      commandsOf: () => [],
    });
    host.joinAccounts({
      Fields: ProviderField,
      Choices: AnalysisField,
      problemOf: analysisProblem,
      settledOf: settledSettings,
      noteOf: (account) => account.household?.provider ?? null,
      inputOf: (account) => ({ household: account.household ?? {} }),
    });
    host.explainHeldAccount(HOUSEHOLD_TEXT.holdsTransactions);
    HOUSEHOLD_FACTS.forEach(host.addAccountFact);
    host.addAccountCard(SettingsChoice);
    host.addAccountCard(AccountTransactions);
    host.addDialog(ImportLauncher);
    host.addMenuCommand({
      id: 'importCsv',
      label: HOUSEHOLD_TEXT.importCsv,
      icon: 'import',
      run: (state) => openImport(state),
      testId: householdIds.importCsv.command,
    });
    host.addPage({
      id: 'transactions',
      title: HOUSEHOLD_TEXT.transactions,
      icon: 'transactions',
      component: TransactionsPage,
    });
    host.addPage({ id: 'reporting', title: HOUSEHOLD_TEXT.reporting, icon: 'reporting' });
    host.addPage({ id: 'rules', title: HOUSEHOLD_TEXT.rules, icon: 'rules' });
    host.addSettingsSection({ id: 'profiles', component: ProfilesSection });
    host.addSettingsSection({ id: 'thresholds', component: ThresholdsSection });
    host.addSettingsSection({ id: 'transfers', component: TransferWindowSection });
    host.addSettingsSection({ id: 'pending', component: PendingDaysSection });
    host.logRefusals(transferRefusalEvent);
    host.logRefusals(pendingRefusalEvent);
    host.addDialog(ImportDropOverlay);
  },
};
