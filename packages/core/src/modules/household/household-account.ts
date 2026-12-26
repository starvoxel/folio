// ------------------------------
// household-account.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The household module's view of an account, such as transfer treatment, and the defaults for a new
 * one.
 */

import type { Id } from '../../domain/id.js';
import type { AccountType } from '../../shared/account.js';

/** The ways money moved into an account can count; an included account's does not (area T). */
export const TRANSFER_TREATMENT = {
  notApplicable: 'notApplicable',
  savings: 'savings',
  spending: 'spending',
} as const;

/** One of the values of `TRANSFER_TREATMENT`. */
export type TransferTreatment = (typeof TRANSFER_TREATMENT)[keyof typeof TRANSFER_TREATMENT];

/** What money leaving the included accounts can count as (T1.5, T1.13). */
export type CountsAs = Exclude<TransferTreatment, typeof TRANSFER_TREATMENT.notApplicable>;

/**
 * What the household module says about one account (S1.2): kept in its own part, keyed by the
 * account's id, so an account exists and archives with none.
 */
export interface HouseholdAccount {
  readonly id: Id<'Account'>;
  readonly provider: string | null;
  readonly includeInAnalysis: boolean;
  readonly transferTreatment: TransferTreatment;
  /**
   * Where the account's latest import comes among all imports, higher being later; null before its
   * first. A count, so the account last used with a provider is known without a clock (I1.6).
   */
  readonly importOrder: number | null;
}

/** The analysis and transfer settings an account of a type starts with (S1.4). */
export interface AccountDefaults {
  readonly includeInAnalysis: boolean;
  readonly transferTreatment: TransferTreatment;
}

const INCLUDED: AccountDefaults = {
  includeInAnalysis: true,
  transferTreatment: TRANSFER_TREATMENT.notApplicable,
};

/** What each account type starts with; `other` is null because it is asked at add time (S1.4). */
const DEFAULTS_BY_TYPE: Readonly<Record<AccountType, AccountDefaults | null>> = {
  chequing: INCLUDED,
  savings: INCLUDED,
  creditCard: INCLUDED,
  other: null,
};

/**
 * Find what a new account of a type starts with.
 * @param type - The account type.
 * @returns The defaults, or null for `other`, which is asked at add time (S1.4).
 */
export function accountDefaults(type: AccountType): AccountDefaults | null {
  return DEFAULTS_BY_TYPE[type];
}
