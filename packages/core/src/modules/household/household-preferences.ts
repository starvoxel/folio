// ------------------------------
// household-preferences.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The household-level settings of the household module, which live in the budget file (AD-11). */

import type { ProviderProfile } from './import/provider-profile.js';
import {
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  type SuspiciousThresholds,
} from './import/suspicious-checks.js';

/** What the household chose for itself; every computer that opens the file uses it. */
export interface HouseholdPreferences {
  /** How many days apart the two sides of a transfer may be to be suggested as a pair (T1.1). */
  readonly transferWindowDays: number;
  /** How many days apart a pending transaction and its later version may be (I1.26). */
  readonly pendingMatchDays: number;
  /** How many days past its date a pending transaction may stay before it is flagged (I1.27). */
  readonly pendingWaitDays: number;
  /**
   * How many days after an import last listed a pending transaction another import may clear it
   * (I1.28); null when none does.
   */
  readonly pendingClearDays: number | null;
  /** When the suspicious-transaction checks trip on an import (I1.24). */
  readonly suspiciousThresholds: SuspiciousThresholds;
  /** The provider profiles the household made or copied (I1.18), oldest first. */
  readonly providerProfiles: readonly ProviderProfile[];
}

/** The widest transfer window: past a month, unrelated amounts start to match. */
export const MAX_TRANSFER_WINDOW_DAYS = 31;

/** The most days a pending setting takes. */
export const MAX_PENDING_DAYS = 90;

/** What the matching window and the waiting time start with (plan decision 12). */
export const DEFAULT_PENDING_DAYS = 10;

/** What the clearing time starts with (plan decision 13). */
export const DEFAULT_PENDING_CLEAR_DAYS = 5;

/** What a new budget starts with. */
export const DEFAULT_HOUSEHOLD_PREFERENCES: HouseholdPreferences = {
  transferWindowDays: 5,
  pendingMatchDays: DEFAULT_PENDING_DAYS,
  pendingWaitDays: DEFAULT_PENDING_DAYS,
  pendingClearDays: DEFAULT_PENDING_CLEAR_DAYS,
  suspiciousThresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
  providerProfiles: [],
};

/**
 * @param days - A window in days.
 * @returns True when it is a whole number from 0, the same day, to the widest window.
 */
export function isTransferWindow(days: number): boolean {
  return Number.isInteger(days) && days >= 0 && days <= MAX_TRANSFER_WINDOW_DAYS;
}

/**
 * @param days - A number of days for a pending setting.
 * @returns True when it is a whole number from 0 to the most allowed.
 */
export function isPendingDays(days: number): boolean {
  return Number.isInteger(days) && days >= 0 && days <= MAX_PENDING_DAYS;
}
