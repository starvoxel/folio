// ------------------------------
// account-settings.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the household module makes of an account: the settings it sends and the facts it shows. */

import type { HouseholdAccount, HouseholdAccountInput, ModuleAccountInput } from '@folio/core';

import { testIds } from '../../app/test-ids.js';
import type { AccountFact } from '../../module-host/ui-module-host.js';
import type { DraftAccount } from '../../setup/setup-draft.js';
import { HOUSEHOLD_TEXT, TREATMENT_LABEL } from './messages.js';

/**
 * @param account - An account the person entered.
 * @returns Its provider; null when left blank.
 */
export function providerOf(account: DraftAccount): string | null {
  const provider = account.household?.provider?.trim() ?? '';
  return provider === '' ? null : provider;
}

/**
 * @param account - An account the person entered.
 * @param isOn - Whether the budget has the module on; without it the account gets no settings.
 * @returns What the module is told when the account is added.
 */
export function householdInputOf(account: DraftAccount, isOn: boolean): ModuleAccountInput {
  if (!isOn) {
    return { household: null };
  }
  const provider = providerOf(account);
  const included = account.household?.includeInAnalysis;
  const household: HouseholdAccountInput = {
    ...(provider === null ? {} : { provider }),
    ...(account.type !== 'other' || included === undefined ? {} : { includeInAnalysis: included }),
  };
  return { household };
}

/**
 * @param textOf - Writes a fact from an account's household settings.
 * @returns The fact's text, or "not tracked" for an account without settings, as in a file with
 *   only Net worth on.
 */
function tracked(textOf: (settings: HouseholdAccount) => string): AccountFact['valueOf'] {
  return (model, accountId) => {
    const settings = model.householdAccounts.find((held) => held.id === accountId);
    return settings === undefined ? HOUSEHOLD_TEXT.notTracked : textOf(settings);
  };
}

/** What the Accounts page shows of the household settings. */
export const HOUSEHOLD_FACTS: readonly AccountFact[] = [
  {
    key: 'provider',
    title: HOUSEHOLD_TEXT.columnProvider,
    testId: testIds.accounts.detail.provider,
    isListed: true,
    valueOf: tracked((settings) => settings.provider ?? HOUSEHOLD_TEXT.noProvider),
  },
  {
    key: 'analysis',
    title: HOUSEHOLD_TEXT.columnAnalysis,
    testId: testIds.accounts.detail.analysis,
    isListed: false,
    valueOf: tracked((settings) =>
      settings.includeInAnalysis ? HOUSEHOLD_TEXT.included : HOUSEHOLD_TEXT.excluded,
    ),
  },
  {
    key: 'treatment',
    title: HOUSEHOLD_TEXT.columnTreatment,
    testId: testIds.accounts.detail.treatment,
    isListed: false,
    valueOf: tracked((settings) => TREATMENT_LABEL[settings.transferTreatment]),
  },
];
