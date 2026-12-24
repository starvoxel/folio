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
import { dayNumber, type LocalDate, type YearMonth } from '../../../domain/local-date.js';
import type { Account } from '../../../shared/account.js';
import type { Result } from '../../../support/result.js';
import { accountActivity, coveredThrough, pickableAccounts } from '../account-balance.js';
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
  /** The profile the account's provider names; null when it has none or names no known profile. */
  readonly profile: ProviderProfile | null;
  readonly coveredThrough: LocalDate | null;
}

/** What staging needs besides the file and the account. */
export interface StagingSettings {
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
            profile: profileOfProvider(settings.provider, profiles),
            coveredThrough: coveredThrough(accountActivity(model, account.id)),
          },
        ];
  });
}

/**
 * @param date - An account's covered-through date.
 * @returns A number that sorts by it, with no date before every date.
 */
function latestDay(date: LocalDate | null): number {
  return date === null ? 0 : dayNumber(date);
}

/**
 * Suggest the account last used with a provider (I1.6): the one whose data runs latest.
 * @param accounts - The accounts to choose from.
 * @param profile - The file's profile.
 * @returns The account, or null when none uses the provider.
 */
export function suggestAccount(
  accounts: readonly ImportAccount[],
  profile: ProviderProfile,
): ImportAccount | null {
  const [latest] = accounts
    .filter((candidate) => candidate.profile?.id === profile.id)
    .sort((left, right) => latestDay(right.coveredThrough) - latestDay(left.coveredThrough));
  return latest ?? null;
}

/**
 * Stage a file against an account of the budget. An account whose provider no profile matches has
 * nothing to disagree with, so it takes the file's provider when the import is confirmed.
 * @param model - The model.
 * @param file - The file that was read.
 * @param into - The chosen account.
 * @param settings - The locked months, the thresholds and the seams.
 * @returns The draft, or why the file is refused for this account.
 */
export function stageForAccount(
  model: BudgetModel,
  file: ImportFile,
  into: ImportAccount,
  settings: StagingSettings,
): Result<ImportDraft, StagingFailure> {
  return stageImport({
    ...settings,
    account: {
      id: into.account.id,
      provider: (into.profile ?? file.profile).id,
      coveredThrough: into.coveredThrough,
    },
    profile: file.profile,
    rows: file.rows,
    existing: model.transactions,
  });
}
