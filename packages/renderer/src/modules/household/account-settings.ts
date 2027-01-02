// ------------------------------
// account-settings.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the household module makes of an account: the settings it sends and the facts it shows. */

import {
  profileOfProvider,
  profilesOf,
  type BudgetModel,
  type HouseholdAccount,
  type HouseholdAccountInput,
  type Id,
  type ModuleAccountInput,
} from '@folio/core';

import { testIds } from '../../app/test-ids.js';
import type { AccountFact } from '../../module-host/ui-module-host.js';
import type { AccountInput } from '../../setup/setup-draft.js';
import { HOUSEHOLD_TEXT, TREATMENT_LABEL } from './messages.js';

/**
 * Keep what counts of what the person typed: a trimmed provider, and the analysis choice only for
 * the type that asks it (S1.4).
 * @param input - What the person typed.
 * @returns The settings the entered account holds.
 */
export function settledSettings(input: AccountInput): ModuleAccountInput {
  const provider = input.household?.provider?.trim() ?? '';
  return {
    household: {
      ...(provider === '' ? {} : { provider }),
      ...(input.type === 'other' ? chosenAnalysis(input.household) : {}),
    },
  };
}

/**
 * @param household - What was chosen so far.
 * @returns The analysis choice alone, without the provider.
 */
function chosenAnalysis(household: ModuleAccountInput['household']): HouseholdAccountInput {
  const { includeInAnalysis, transferTreatment } = household ?? {};
  return {
    ...(includeInAnalysis === undefined ? {} : { includeInAnalysis }),
    ...(transferTreatment === undefined ? {} : { transferTreatment }),
  };
}

/**
 * @param model - The budget.
 * @param accountId - An account.
 * @returns Its household settings, or null when it has none yet.
 */
export function householdSettingsOf(
  model: BudgetModel,
  accountId: Id<'Account'>,
): HouseholdAccount | null {
  return model.householdAccounts.find(({ id }) => id === accountId) ?? null;
}

/**
 * @param textOf - Writes a fact from an account's household settings.
 * @returns The fact's text, or that an account added while the module was not active still needs a choice.
 */
function tracked(
  textOf: (settings: HouseholdAccount, model: BudgetModel) => string,
): AccountFact['valueOf'] {
  return (model, accountId) => {
    const settings = householdSettingsOf(model, accountId);
    return settings === null ? HOUSEHOLD_TEXT.needsChoice : textOf(settings, model);
  };
}

/**
 * @param settings - An account's settings; an import sets the provider to a profile's id.
 * @param settings.provider - The provider.
 * @param model - The model, for the household's own profiles.
 * @returns The profile's name, or what the person typed when no profile matches.
 */
function providerText({ provider }: HouseholdAccount, model: BudgetModel): string {
  const profile = profileOfProvider(provider, profilesOf(model.householdPreferences));
  return profile?.name ?? provider ?? HOUSEHOLD_TEXT.noProvider;
}

const ANALYSIS_SECTION = {
  testId: testIds.accounts.detail.analysisSettings,
  title: HOUSEHOLD_TEXT.analysisTitle,
};

/** What the Accounts page shows of the household settings. */
export const HOUSEHOLD_FACTS: readonly AccountFact[] = [
  {
    key: 'provider',
    title: HOUSEHOLD_TEXT.columnProvider,
    testId: testIds.accounts.detail.provider,
    section: null,
    valueOf: tracked(providerText),
  },
  {
    key: 'analysis',
    title: HOUSEHOLD_TEXT.columnAnalysis,
    testId: testIds.accounts.detail.analysis,
    section: ANALYSIS_SECTION,
    valueOf: tracked((settings) =>
      settings.includeInAnalysis ? HOUSEHOLD_TEXT.included : HOUSEHOLD_TEXT.excluded,
    ),
  },
  {
    key: 'treatment',
    title: HOUSEHOLD_TEXT.columnTreatment,
    testId: testIds.accounts.detail.treatment,
    section: ANALYSIS_SECTION,
    valueOf: tracked((settings) => TREATMENT_LABEL[settings.transferTreatment]),
  },
];
