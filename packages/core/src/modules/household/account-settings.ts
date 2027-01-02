// ------------------------------
// account-settings.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * What the household module does when an account is added, edited or deleted: it keeps the account's
 * analysis flag and transfer treatment beside it (S1.2, S1.4).
 */

import { GLOBAL_SCOPE } from '../../commands/change-set.js';
import type { BudgetModel } from '../../budget/model.js';
import type { AccountParticipant, AccountPlan } from '../../commands/account-participant.js';
import type { Id } from '../../domain/id.js';
import type { Account, AccountType } from '../../shared/account.js';
import { err, ok, type Result } from '../../support/result.js';
import { HOUSEHOLD_CHANGE } from './changes.js';
import {
  accountDefaults,
  TRANSFER_TREATMENT,
  type HouseholdAccount,
  type TransferTreatment,
} from './household-account.js';
import { removeRules } from './rules/remove-rules.js';
import { CONDITION_KIND } from './rules/rule.js';
import { hasTransactions } from './transaction.js';

/** Why the module refuses an account command. */
export const ACCOUNT_SETTINGS_FAILURE = {
  choiceNotNeeded: 'choiceNotNeeded',
  choiceRequired: 'choiceRequired',
} as const;

/** One of the values of `ACCOUNT_SETTINGS_FAILURE`. */
export type AccountSettingsFailureCode =
  (typeof ACCOUNT_SETTINGS_FAILURE)[keyof typeof ACCOUNT_SETTINGS_FAILURE];

/** What the household module is told about an account; omitted fields take the type's defaults. */
export interface HouseholdAccountInput {
  readonly provider?: string | null;
  /** Required for `other`, which has no default (S1.4). */
  readonly includeInAnalysis?: boolean;
  readonly transferTreatment?: TransferTreatment;
}

/** The module's part in the account commands. */
export const HOUSEHOLD_ACCOUNTS: AccountParticipant = {
  holdsRecords: (model, id) => hasTransactions(model.transactions, id),
  add: (model, account, { household }) =>
    household === null
      ? ok([])
      : planNewSettings(account, household ?? {}, model.householdAccounts.length),
  edit: (model, account, { household }) => planEdit(model, account, household),
  remove: (model, id) => {
    const held = settingsOf(model, id);
    const rules = removeRules(model, ({ conditions }) =>
      conditions.some((each) => each.kind === CONDITION_KIND.account && each.accountId === id),
    );
    return held === null
      ? rules
      : [
          {
            kind: HOUSEHOLD_CHANGE.householdAccount,
            scope: GLOBAL_SCOPE,
            before: held,
            after: null,
          },
          ...rules,
        ];
  },
};

/**
 * @param model - The model.
 * @param id - An account.
 * @returns Its settings and their position, or null when it has none.
 */
function settingsOf(
  model: BudgetModel,
  id: Id<'Account'>,
): { readonly index: number; readonly value: HouseholdAccount } | null {
  const index = model.householdAccounts.findIndex((settings) => settings.id === id);
  const value = model.householdAccounts[index];
  return value === undefined ? null : { index, value };
}

/**
 * Plan the settings of an account that has none.
 * @param account - The account.
 * @param input - What was asked; the type's defaults fill the rest.
 * @param index - Where they go among the settings.
 * @returns The new settings, or a refusal when the type has no default and nothing was chosen.
 */
export function planNewSettings(
  account: Account,
  input: HouseholdAccountInput,
  index: number,
): AccountPlan {
  const settled = settleTreatment(account.type, input);
  if (!settled.ok) {
    return settled;
  }
  const value = {
    id: account.id,
    provider: input.provider ?? null,
    ...settled.value,
    importOrder: null,
  };
  return ok([
    {
      kind: HOUSEHOLD_CHANGE.householdAccount,
      scope: GLOBAL_SCOPE,
      before: null,
      after: { index, value },
    },
  ]);
}

/**
 * @param model - The model.
 * @param account - The account after the edit.
 * @param input - What the command carried, if anything.
 * @returns The changed settings. An account without any gets them, unless nothing was carried.
 */
function planEdit(
  model: BudgetModel,
  account: Account,
  input: HouseholdAccountInput | undefined,
): AccountPlan {
  const before = settingsOf(model, account.id);
  if (before === null) {
    return input === undefined
      ? ok([])
      : planNewSettings(account, input, model.householdAccounts.length);
  }
  const settled = settleTreatment(account.type, {
    includeInAnalysis: input?.includeInAnalysis ?? before.value.includeInAnalysis,
    transferTreatment: input?.transferTreatment ?? before.value.transferTreatment,
  });
  if (!settled.ok) {
    return settled;
  }
  const provider = input?.provider === undefined ? before.value.provider : input.provider;
  return ok([
    {
      kind: HOUSEHOLD_CHANGE.householdAccount,
      scope: GLOBAL_SCOPE,
      before,
      after: { index: before.index, value: { ...before.value, provider, ...settled.value } },
    },
  ]);
}

/**
 * Settle the analysis flag and transfer treatment for a type, from what was asked and the defaults.
 * @param type - The account type.
 * @param asked - What the command carried, if anything.
 * @returns The settings, or a refusal when an `other` account's choice is missing or contradicts.
 */
function settleTreatment(
  type: AccountType,
  asked: Omit<HouseholdAccountInput, 'provider'>,
): Result<
  Pick<HouseholdAccount, 'includeInAnalysis' | 'transferTreatment'>,
  { readonly code: AccountSettingsFailureCode }
> {
  const defaults = accountDefaults(type);
  const includeInAnalysis = asked.includeInAnalysis ?? defaults?.includeInAnalysis;
  if (includeInAnalysis === undefined) {
    return err({ code: ACCOUNT_SETTINGS_FAILURE.choiceRequired });
  }
  if (includeInAnalysis) {
    return ok({ includeInAnalysis, transferTreatment: TRANSFER_TREATMENT.notApplicable });
  }
  const treatment = asked.transferTreatment ?? defaults?.transferTreatment;
  if (treatment === undefined || treatment === TRANSFER_TREATMENT.notApplicable) {
    return err({ code: ACCOUNT_SETTINGS_FAILURE.choiceRequired });
  }
  return ok({ includeInAnalysis, transferTreatment: treatment });
}
