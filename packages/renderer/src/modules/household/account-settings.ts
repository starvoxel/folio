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
  const included = input.type === 'other' ? input.household?.includeInAnalysis : undefined;
  return {
    household: {
      ...(provider === '' ? {} : { provider }),
      ...(included === undefined ? {} : { includeInAnalysis: included }),
    },
  };
}

/**
 * @param textOf - Writes a fact from an account's household settings.
 * @returns The fact's text, or "not tracked" for an account without settings, as in a file with
 *   only Net worth on.
 */
function tracked(
  textOf: (settings: HouseholdAccount, model: BudgetModel) => string,
): AccountFact['valueOf'] {
  return (model, accountId) => {
    const settings = model.householdAccounts.find((held) => held.id === accountId);
    return settings === undefined ? HOUSEHOLD_TEXT.notTracked : textOf(settings, model);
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
