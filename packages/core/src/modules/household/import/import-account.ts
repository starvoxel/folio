// ------------------------------
// import-account.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Matches accounts with provider profiles for the import dialog: which account to suggest (I1.6)
 * and staging a file against an account of the budget (I1.25).
 */

import type { BudgetModel } from '../../../budget/model.js';
import type { LocalDate, YearMonth } from '../../../domain/local-date.js';
import type { Account } from '../../../shared/account.js';
import type { Result } from '../../../support/result.js';
import { accountActivity, coveredThrough, pickableAccounts } from '../account-balance.js';
import type { HouseholdAccount } from '../household-account.js';
import { heldPending } from '../pending-transactions.js';
import { profilesOf } from './bundled-profiles.js';
import { foldHeader } from './header-matching.js';
import type { ImportFile } from './import-file.js';
import type { StagingFailure } from './import-failures.js';
import type { ImportSeams } from './import-seams.js';
import type { ProviderProfile } from './provider-profile.js';
import { stageImport, type ImportDraft } from './stage-import.js';
import type { SuspiciousThresholds } from './suspicious-checks.js';

/** An account a file can be imported into. */
export interface ImportAccount {
  readonly account: Account;
  /** What the account says its provider is; null when it says nothing. */
  readonly provider: string | null;
  /** The profile the provider names; null when it has none or names no known profile. */
  readonly profile: ProviderProfile | null;
  /** Its place among the budget's imports, higher being later; null before its first. */
  readonly importOrder: number | null;
  readonly coveredThrough: LocalDate | null;
}

/** What staging needs besides the file and the account. */
export interface StagingSettings {
  /** The day of the import, from the clock. */
  readonly importedOn: LocalDate;
  readonly lockedMonths: readonly YearMonth[];
  readonly thresholds: SuspiciousThresholds;
  readonly seams: ImportSeams;
}

/**
 * Find the profile an account's provider names. A provider can be typed by hand, so the profile's
 * id and its name both match, whatever their case and spacing.
 * @param provider - The account's provider, or null.
 * @param profiles - The profiles.
 * @returns The profile, or null when none matches.
 */
export function profileOfProvider(
  provider: string | null,
  profiles: readonly ProviderProfile[],
): ProviderProfile | null {
  if (provider === null) {
    return null;
  }
  const wanted = foldHeader(provider);
  return (
    profiles.find((profile) => foldHeader(profile.id) === wanted) ??
    profiles.find((profile) => foldHeader(profile.name) === wanted) ??
    null
  );
}

/**
 * List the accounts whose provider names a profile, archived ones included.
 * @param model - The model.
 * @param profile - The profile.
 * @returns The household settings of each.
 */
export function accountsUsing(
  model: BudgetModel,
  profile: ProviderProfile,
): readonly HouseholdAccount[] {
  const profiles = profilesOf(model.householdPreferences);
  return model.householdAccounts.filter(
    ({ provider }) => profileOfProvider(provider, profiles)?.id === profile.id,
  );
}

/**
 * List the accounts a file can be imported into: not archived, and tracked by the household.
 * @param model - The model.
 * @param profiles - The profiles.
 * @returns The accounts, in model order.
 */
export function importAccounts(
  model: BudgetModel,
  profiles: readonly ProviderProfile[],
): readonly ImportAccount[] {
  return pickableAccounts(model).flatMap((account) => {
    const settings = model.householdAccounts.find((candidate) => candidate.id === account.id);
    return settings === undefined
      ? []
      : [
          {
            account,
            provider: settings.provider,
            profile: profileOfProvider(settings.provider, profiles),
            importOrder: settings.importOrder,
            coveredThrough: coveredThrough(accountActivity(model, account.id)),
          },
        ];
  });
}

/**
 * Tell whether a provider's files are read by the profile chosen for a file. Copying a built-in
 * profile must not stop the accounts that name the original while it still fits the file.
 * @param file - The file that was read.
 * @param providerId - The id of the account's profile, or what it names instead.
 * @returns True when it is the file's profile, or one of the alternatives.
 */
function isProviderOf(file: ImportFile, providerId: string | undefined): boolean {
  return [file.profile, ...file.alternatives].some((profile) => profile.id === providerId);
}

/**
 * Suggest the account last used with a file's provider (I1.6), or its first one before any import.
 * @param accounts - The accounts to choose from.
 * @param file - The file that was read.
 * @returns The account, or null when none uses the provider.
 */
export function suggestAccount(
  accounts: readonly ImportAccount[],
  file: ImportFile,
): ImportAccount | null {
  const [last] = accounts
    .filter((candidate) => isProviderOf(file, candidate.profile?.id))
    .sort((left, right) => (right.importOrder ?? 0) - (left.importOrder ?? 0));
  return last ?? null;
}

/**
 * Stage a file against an account of the budget. An account with no provider takes the file's when
 * the import is confirmed; one that names another provider is refused, known to Folio or not (I1.25).
 * @param model - The model.
 * @param file - The file that was read.
 * @param into - The chosen account.
 * @param settings - The day, the locked months, the thresholds and the seams.
 * @returns The draft, or why the file is refused for this account.
 */
export function stageForAccount(
  model: BudgetModel,
  file: ImportFile,
  into: ImportAccount,
  settings: StagingSettings,
): Result<ImportDraft, StagingFailure> {
  const provider = into.profile?.id ?? into.provider ?? file.profile.id;
  return stageImport({
    ...settings,
    account: {
      id: into.account.id,
      provider: isProviderOf(file, provider) ? file.profile.id : provider,
      coveredThrough: into.coveredThrough,
    },
    profile: file.profile,
    rows: file.rows,
    existing: model.transactions,
    held: heldPending(model, into.account.id, settings.lockedMonths),
    pendingMatchDays: model.householdPreferences.pendingMatchDays,
    pendingClearDays: model.householdPreferences.pendingClearDays,
  });
}
