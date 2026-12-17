// ------------------------------
// account.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The shared account record: its types, archive periods and starting balance, available to every
 * module.
 */

import type { Id } from '../domain/id.js';
import type { LocalDate } from '../domain/local-date.js';
import { negateMoney, type Money } from '../domain/money.js';

/**
 * The account types (S1.3). Investments, mortgages and other loans are net worth entries, not
 * accounts, so no type refers to one (plans/modular-file-foundation.md).
 */
export const ACCOUNT_TYPES = ['chequing', 'savings', 'creditCard', 'other'] as const;

/** One of the account types of S1.3. */
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** A stretch of time an account was archived; `unarchivedOn` is null while it still is. */
export interface ArchivePeriod {
  readonly archivedFrom: LocalDate;
  readonly unarchivedOn: LocalDate | null;
}

/**
 * What the account held when its history starts (S1.5). The date is empty until the first import
 * is confirmed, and is then the day before the earliest imported row.
 */
export interface StartingBalance {
  /** Signed: money owed on a credit card is negative. */
  readonly amount: Money;
  readonly on: LocalDate | null;
}

/**
 * An account of the shared core (S1.2): it exists with no module switched on. Household settings
 * hang off it by id in their own part, so nothing here says how a module treats it.
 */
export interface Account {
  readonly id: Id<'Account'>;
  readonly name: string;
  readonly type: AccountType;
  /**
   * Who owns it: empty means the household, two ids make a joint account. No people record exists
   * yet, so an id nothing explains is accepted and kept.
   */
  readonly owners: readonly Id<'Person'>[];
  /** Oldest first; only the last may be open. Needed because S1.14 and S1.15 depend on dates. */
  readonly archivePeriods: readonly ArchivePeriod[];
  /** Null while the person has not entered one; it can be skipped (S1.5). */
  readonly startingBalance: StartingBalance | null;
}

/**
 * Tell whether an account holds money owed, which is entered as an amount owed (S1.5).
 * @param type - The account type.
 * @returns True for a credit card.
 */
export function isLiability(type: AccountType): boolean {
  return type === 'creditCard';
}

/**
 * Turn what the person typed into the signed balance that is stored. A credit card is
 * labelled "Amount owed" and typed positive; it is stored negative. Typing a negative amount
 * there means the account is in credit, and is stored positive.
 * @param type - The account type.
 * @param entered - The amount as typed.
 * @returns The signed balance to store.
 */
export function storedBalance(type: AccountType, entered: Money): Money {
  return isLiability(type) ? negateMoney(entered) : entered;
}

/**
 * Turn a stored balance back into what the person sees and types.
 * @param type - The account type.
 * @param stored - The signed balance.
 * @returns The amount to show, owed amounts positive for a credit card.
 */
export function enteredBalance(type: AccountType, stored: Money): Money {
  return storedBalance(type, stored);
}

/**
 * Tell whether an account is archived now.
 * @param account - The account.
 * @returns True when its last archive period is still open.
 */
export function isArchived(account: Account): boolean {
  return account.archivePeriods.at(-1)?.unarchivedOn === null;
}
