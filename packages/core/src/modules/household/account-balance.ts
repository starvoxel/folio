// ------------------------------
// account-balance.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Works out an account's current balance from a known balance and the activity after it. */

import type { LocalDate } from '../../domain/local-date.js';
import { addMoney, sumMoney, type Money } from '../../domain/money.js';
import { isArchived, type Account, type AccountType } from '../../shared/account.js';
import type { HouseholdAccount } from './household-account.js';
import type { BudgetModel } from '../../budget/model.js';
import { OBSERVATION_SOURCE, type ObservationSource } from '../../shared/observation.js';

/** Where a known balance came from. */
export const BALANCE_SOURCE = {
  csv: 'csv',
  confirmed: 'confirmed',
  starting: 'starting',
} as const;

/** One of the balance sources. */
export type BalanceSource = (typeof BALANCE_SOURCE)[keyof typeof BALANCE_SOURCE];

/** Whether the current balance is known. */
export const BALANCE_KIND = { known: 'known', unknown: 'unknown' } as const;

/** A balance the bank or the person stated, true at the end of its date. */
export interface KnownBalance {
  readonly date: LocalDate;
  readonly amount: Money;
  /** A figure from an imported file, or one the person confirmed. */
  readonly source: Exclude<BalanceSource, typeof BALANCE_SOURCE.starting>;
}

/** What the balance needs to know about one transaction. */
export interface PostedAmount {
  readonly date: LocalDate;
  /** Signed: money in is positive, money out negative. */
  readonly amount: Money;
}

/** What the balance reads of an account's history; `accountActivity` reads it from the model. */
export interface AccountActivity {
  readonly knownBalances: readonly KnownBalance[];
  readonly transactions: readonly PostedAmount[];
}

/** The balance of an account now, or the fact that none is known (S1.18). */
export type CurrentBalance =
  | {
      readonly kind: typeof BALANCE_KIND.known;
      readonly amount: Money;
      /** The latest date the figure covers; null while it is only an undated starting balance. */
      readonly asOf: LocalDate | null;
      readonly basedOn: BalanceSource;
    }
  | { readonly kind: typeof BALANCE_KIND.unknown };

/** What the account detail view shows (S1.17). */
export interface AccountDetail {
  readonly type: AccountType;
  /** The household module's settings for the account; null when it has none. */
  readonly household: Omit<HouseholdAccount, 'id' | 'importOrder'> | null;
  readonly archived: boolean;
  readonly balance: CurrentBalance;
  /** The date of the latest transaction, or null when there are none. */
  readonly coveredThrough: LocalDate | null;
}

/** Which source wins when two balances share a date: the person's word over a file over a guess. */
const SOURCE_RANK: Readonly<Record<BalanceSource, number>> = {
  [BALANCE_SOURCE.confirmed]: 3,
  [BALANCE_SOURCE.csv]: 2,
  [BALANCE_SOURCE.starting]: 1,
};

/**
 * Work out the current balance: the latest known balance, adjusted by the transactions dated after
 * it (S1.18). A known balance is true at the end of its date, so transactions on that date are
 * already in it. The dated starting balance counts as a known balance; an undated one is used only
 * while the account has no transactions. With nothing known it says so.
 * @param account - The account.
 * @param activity - Its known balances and transactions.
 * @returns The balance, or `unknown`.
 */
export function currentBalance(account: Account, activity: AccountActivity): CurrentBalance {
  const candidates: { date: LocalDate; amount: Money; source: BalanceSource }[] = [
    ...activity.knownBalances,
  ];
  const starting = account.startingBalance;
  if (starting?.on != null) {
    candidates.push({
      date: starting.on,
      amount: starting.amount,
      source: BALANCE_SOURCE.starting,
    });
  }
  const latest = candidates.reduce<(typeof candidates)[number] | null>(
    (best, candidate) =>
      best === null ||
      candidate.date > best.date ||
      (candidate.date === best.date && SOURCE_RANK[candidate.source] > SOURCE_RANK[best.source])
        ? candidate
        : best,
    null,
  );
  if (latest === null) {
    return starting !== null && activity.transactions.length === 0
      ? {
          kind: BALANCE_KIND.known,
          amount: starting.amount,
          asOf: null,
          basedOn: BALANCE_SOURCE.starting,
        }
      : { kind: BALANCE_KIND.unknown };
  }
  const later = activity.transactions.filter((posted) => posted.date > latest.date);
  const lastDate = later.reduce(
    (max, posted) => (posted.date > max ? posted.date : max),
    latest.date,
  );
  return {
    kind: BALANCE_KIND.known,
    amount: addMoney(latest.amount, sumMoney(later.map((posted) => posted.amount))),
    asOf: lastDate,
    basedOn: latest.source,
  };
}

/**
 * Find the date an account's transactions run to.
 * @param activity - The account's activity.
 * @returns The latest transaction date, or null when there are none.
 */
export function coveredThrough(activity: AccountActivity): LocalDate | null {
  return activity.transactions.reduce<LocalDate | null>(
    (max, posted) => (max === null || posted.date > max ? posted.date : max),
    null,
  );
}

/**
 * Collect what the account detail view shows (S1.17).
 * @param account - The account.
 * @param household - Its household settings, or null when it has none.
 * @param activity - Its known balances and transactions.
 * @returns The detail.
 */
export function accountDetail(
  account: Account,
  household: HouseholdAccount | null,
  activity: AccountActivity,
): AccountDetail {
  return {
    type: account.type,
    household:
      household === null
        ? null
        : {
            provider: household.provider,
            includeInAnalysis: household.includeInAnalysis,
            transferTreatment: household.transferTreatment,
          },
    archived: isArchived(account),
    balance: currentBalance(account, activity),
    coveredThrough: coveredThrough(activity),
  };
}

/** The balance source each observation source counts as: a file's, or the person's word. */
const BALANCE_SOURCE_OF: Readonly<Record<ObservationSource, KnownBalance['source']>> = {
  [OBSERVATION_SOURCE.imported]: BALANCE_SOURCE.csv,
  [OBSERVATION_SOURCE.confirmed]: BALANCE_SOURCE.confirmed,
  [OBSERVATION_SOURCE.entered]: BALANCE_SOURCE.confirmed,
};

/**
 * Read an account's activity from the model: its transactions and its observed balances. The
 * covered-through date (I1.12) follows from it, so an import or its undo moves it with no stored date.
 * @param model - The model.
 * @param accountId - The account.
 * @returns Its known balances and transactions.
 */
export function accountActivity(model: BudgetModel, accountId: Account['id']): AccountActivity {
  return {
    knownBalances: model.observations
      .filter((observation) => observation.subject === accountId)
      .map(({ date, value, source }) => ({
        date,
        amount: value,
        source: BALANCE_SOURCE_OF[source],
      })),
    transactions: model.transactions
      .filter((transaction) => transaction.accountId === accountId)
      .map(({ date, amount }) => ({ date, amount })),
  };
}

/**
 * List the accounts a picker offers: the ones that are not archived (S1.14).
 * @param model - The model.
 * @returns The accounts, in model order.
 */
export function pickableAccounts(model: BudgetModel): readonly Account[] {
  return model.accounts.filter((account) => !isArchived(account));
}

/** The analysis settings of every account at one moment, which a month freezes when it closes. */
export type AccountSettingsSnapshot = readonly Omit<HouseholdAccount, 'provider' | 'importOrder'>[];

/**
 * Copy every account's analysis settings, so a closed month keeps what applied when it closed and
 * a later change to the live account cannot reach it.
 * @param model - The model.
 * @returns The snapshot.
 */
export function snapshotAccountSettings(model: BudgetModel): AccountSettingsSnapshot {
  return model.householdAccounts.map((settings) => ({
    id: settings.id,
    includeInAnalysis: settings.includeInAnalysis,
    transferTreatment: settings.transferTreatment,
  }));
}
