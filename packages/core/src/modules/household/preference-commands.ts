// ------------------------------
// preference-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The commands on the household's preferences, with their refusal codes and planners. */

import type { BudgetModel } from '../../budget/model.js';
import { GLOBAL_SCOPE, type ChangePart } from '../../commands/change-set.js';
import type { Planned, Planners } from '../../commands/planner.js';
import { err, ok } from '../../support/result.js';
import { HOUSEHOLD_CHANGE } from './changes.js';
import type { HouseholdAccount } from './household-account.js';
import {
  isPendingDays,
  isTransferWindow,
  type HouseholdPreferences,
} from './household-preferences.js';
import { profilesOf } from './import/bundled-profiles.js';
import { foldHeader } from './import/header-matching.js';
import { accountsUsing } from './import/import-account.js';
import {
  isOwnProfile,
  providerProfileSchema,
  type ProviderProfile,
} from './import/provider-profile.js';
import { removeRules } from './rules/remove-rules.js';
import { thresholdProblems, type SuspiciousThresholds } from './import/suspicious-checks.js';

/** The kinds of the preference commands. */
export const PREFERENCE_COMMAND = {
  setTransferWindow: 'setTransferWindow',
  setPendingDays: 'setPendingDays',
  setSuspiciousThresholds: 'setSuspiciousThresholds',
  saveProviderProfile: 'saveProviderProfile',
  deleteProviderProfile: 'deleteProviderProfile',
} as const;

/** Why only a preference command can be refused. */
export const PREFERENCE_FAILURE = {
  transferWindowOutOfRange: 'transferWindowOutOfRange',
  pendingDaysOutOfRange: 'pendingDaysOutOfRange',
  thresholdOutOfRange: 'thresholdOutOfRange',
  builtInProfile: 'builtInProfile',
  invalidProfile: 'invalidProfile',
  profileNameTaken: 'profileNameTaken',
  unknownProfile: 'unknownProfile',
} as const;

/** One of the values of `PREFERENCE_FAILURE`. */
export type PreferenceFailureCode = (typeof PREFERENCE_FAILURE)[keyof typeof PREFERENCE_FAILURE];

/** The commands on the household's preferences. */
export type PreferenceCommand =
  | {
      readonly kind: typeof PREFERENCE_COMMAND.setTransferWindow;
      /** A whole number of days, 0 to `MAX_TRANSFER_WINDOW_DAYS`. */
      readonly days: number;
    }
  | {
      readonly kind: typeof PREFERENCE_COMMAND.setPendingDays;
      /** Whole numbers of days, 0 to `MAX_PENDING_DAYS`. */
      readonly matchDays: number;
      readonly waitDays: number;
      /** Null turns clearing off. */
      readonly clearDays: number | null;
    }
  | {
      readonly kind: typeof PREFERENCE_COMMAND.setSuspiciousThresholds;
      readonly thresholds: SuspiciousThresholds;
    }
  | {
      readonly kind: typeof PREFERENCE_COMMAND.saveProviderProfile;
      /** A new profile of the household's own, or one it has, changed. */
      readonly profile: ProviderProfile;
      /** A profile whose accounts change to this one, for a bank that changed its file. */
      readonly takesAccountsOf?: string;
    }
  | {
      readonly kind: typeof PREFERENCE_COMMAND.deleteProviderProfile;
      readonly id: string;
    };

/** One preference command. */
type PreferenceCommandOf<Kind extends PreferenceCommand['kind']> = Extract<
  PreferenceCommand,
  { readonly kind: Kind }
>;

/** The function that plans each preference command. */
export const PREFERENCE_PLANNERS: Planners<PreferenceCommand, PreferenceFailureCode> = {
  [PREFERENCE_COMMAND.setTransferWindow]: planSetTransferWindow,
  [PREFERENCE_COMMAND.setPendingDays]: planSetPendingDays,
  [PREFERENCE_COMMAND.setSuspiciousThresholds]: planSetSuspiciousThresholds,
  [PREFERENCE_COMMAND.saveProviderProfile]: planSaveProviderProfile,
  [PREFERENCE_COMMAND.deleteProviderProfile]: planDeleteProviderProfile,
};

/**
 * Plan a change of the preferences.
 * @param model - The model.
 * @param changes - The preferences that change.
 * @param others - What changes with them.
 * @returns The plan. It touches no month.
 */
function change(
  model: BudgetModel,
  changes: Partial<HouseholdPreferences>,
  others: readonly ChangePart[] = [],
): Planned<PreferenceFailureCode> {
  const before = model.householdPreferences;
  const part: ChangePart = {
    kind: HOUSEHOLD_CHANGE.householdPreferences,
    scope: GLOBAL_SCOPE,
    before,
    after: { ...before, ...changes },
  };
  return ok({ parts: [part, ...others], touchedMonths: [] });
}

/**
 * Change the transfer window. Suggestions are derived, so only the next run changes and no stored
 * decision does.
 * @param model - The model.
 * @param command - The command.
 * @returns The plan.
 */
function planSetTransferWindow(
  model: BudgetModel,
  command: PreferenceCommandOf<typeof PREFERENCE_COMMAND.setTransferWindow>,
): Planned<PreferenceFailureCode> {
  return isTransferWindow(command.days)
    ? change(model, { transferWindowDays: command.days })
    : err({ code: PREFERENCE_FAILURE.transferWindowOutOfRange });
}

/**
 * Change how pending transactions are matched, flagged and cleared (I1.24). All are read when needed,
 * so no stored transaction changes.
 * @param model - The model.
 * @param command - The command.
 * @returns The plan.
 */
function planSetPendingDays(
  model: BudgetModel,
  command: PreferenceCommandOf<typeof PREFERENCE_COMMAND.setPendingDays>,
): Planned<PreferenceFailureCode> {
  const { matchDays, waitDays, clearDays } = command;
  const isInRange = [matchDays, waitDays, clearDays ?? 0].every(isPendingDays);
  return isInRange
    ? change(model, {
        pendingMatchDays: matchDays,
        pendingWaitDays: waitDays,
        pendingClearDays: clearDays,
      })
    : err({ code: PREFERENCE_FAILURE.pendingDaysOutOfRange });
}

/**
 * Change when the suspicious checks trip (I1.24). Flags already stored stay as they are.
 * @param model - The model.
 * @param command - The command.
 * @returns The plan.
 */
function planSetSuspiciousThresholds(
  model: BudgetModel,
  command: PreferenceCommandOf<typeof PREFERENCE_COMMAND.setSuspiciousThresholds>,
): Planned<PreferenceFailureCode> {
  return thresholdProblems(command.thresholds).length === 0
    ? change(model, { suspiciousThresholds: command.thresholds })
    : err({ code: PREFERENCE_FAILURE.thresholdOutOfRange });
}

/**
 * Tell whether another profile already has a profile's name, or has it as its id.
 * @param preferences - The household's preferences.
 * @param profile - The profile.
 * @returns True when it cannot be saved under that name.
 */
export function isProfileNameTaken(
  preferences: HouseholdPreferences,
  profile: Pick<ProviderProfile, 'id' | 'name'>,
): boolean {
  const wanted = foldHeader(profile.name);
  return profilesOf(preferences).some(
    ({ id, name }) => id !== profile.id && [id, name].map(foldHeader).includes(wanted),
  );
}

/**
 * Add a profile of the household's own, or replace the one with its id. No two profiles may share a
 * name, since an account can name its provider by hand. Accounts that name the profile that way
 * follow it when it is renamed.
 * @param model - The model.
 * @param command - The command.
 * @returns The plan.
 */
function planSaveProviderProfile(
  model: BudgetModel,
  command: PreferenceCommandOf<typeof PREFERENCE_COMMAND.saveProviderProfile>,
): Planned<PreferenceFailureCode> {
  const { profile } = command;
  if (!isOwnProfile(profile)) {
    return err({ code: PREFERENCE_FAILURE.builtInProfile });
  }
  if (!providerProfileSchema.safeParse(profile).success) {
    return err({ code: PREFERENCE_FAILURE.invalidProfile });
  }
  if (isProfileNameTaken(model.householdPreferences, profile)) {
    return err({ code: PREFERENCE_FAILURE.profileNameTaken });
  }
  const wanted = foldHeader(profile.name);
  const known = profilesOf(model.householdPreferences);
  const { providerProfiles } = model.householdPreferences;
  const before = providerProfiles.find((candidate) => candidate.id === profile.id);
  const replaced = known.find((candidate) => candidate.id === command.takesAccountsOf);
  const moved = [
    ...(before === undefined || foldHeader(before.name) === wanted
      ? []
      : accountsUsing(model, before)),
    ...(replaced === undefined ? [] : accountsUsing(model, replaced)),
  ];
  return change(
    model,
    {
      providerProfiles:
        before === undefined
          ? [...providerProfiles, profile]
          : providerProfiles.map((held) => (held === before ? profile : held)),
    },
    withProvider(model, new Set(moved), profile.id),
  );
}

/**
 * Delete a profile of the household's own (I1.18), with the rules that belong to it (C1.6). The
 * accounts that use it keep their transactions and have no provider until their next import, which
 * would otherwise be refused (I1.25). Lines its rules categorized keep their category.
 * @param model - The model.
 * @param command - The command.
 * @returns The plan.
 */
function planDeleteProviderProfile(
  model: BudgetModel,
  command: PreferenceCommandOf<typeof PREFERENCE_COMMAND.deleteProviderProfile>,
): Planned<PreferenceFailureCode> {
  const { providerProfiles } = model.householdPreferences;
  const deleted = providerProfiles.find((profile) => profile.id === command.id);
  if (deleted === undefined) {
    return err({ code: PREFERENCE_FAILURE.unknownProfile });
  }
  return change(
    model,
    { providerProfiles: providerProfiles.filter((profile) => profile !== deleted) },
    [
      ...withProvider(model, new Set(accountsUsing(model, deleted)), null),
      ...removeRules(model, (rule) => rule.profileId === deleted.id),
    ],
  );
}

/**
 * @param model - The model.
 * @param accounts - Accounts of the household.
 * @param provider - Their new provider, or null for none.
 * @returns The parts that change them.
 */
function withProvider(
  model: BudgetModel,
  accounts: ReadonlySet<HouseholdAccount>,
  provider: string | null,
): readonly ChangePart[] {
  return [...accounts].map((account): ChangePart => {
    const index = model.householdAccounts.indexOf(account);
    return {
      kind: HOUSEHOLD_CHANGE.householdAccount,
      scope: GLOBAL_SCOPE,
      before: { index, value: account },
      after: { index, value: { ...account, provider } },
    };
  });
}
