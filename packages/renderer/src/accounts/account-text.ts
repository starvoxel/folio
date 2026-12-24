// ------------------------------
// account-text.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Writes what the Accounts list and the detail view say about one account, once for both. */

import {
  BALANCE_KIND,
  BUNDLED_PROFILES,
  enteredBalance,
  isLiability,
  profileOfProvider,
  type AccountType,
  type CurrentBalance,
} from '@folio/core';

import { formatMoney } from '../app/money-label.js';
import { formatDayLabel } from '../app/month-label.js';
import { ACCOUNT_TYPE_LABEL } from '../setup/setup-messages.js';
import type { AccountSummary } from './account-view.js';
import { ACCOUNTS_TEXT, TREATMENT_LABEL } from './accounts-messages.js';

/** The text of each fact about an account. */
export interface AccountTexts {
  readonly type: string;
  readonly provider: string;
  readonly dataThrough: string;
  readonly analysis: string;
  readonly treatment: string;
  /** "Amount owed" for a credit card, "Current balance" otherwise. */
  readonly balanceLabel: string;
  readonly balance: string;
  /** Such as "Status: Active", shown beside the account's name. */
  readonly status: string;
}

/**
 * @param type - The account type.
 * @param balance - Its current balance.
 * @returns The balance as the person reads it: owed amounts positive on a credit card (S1.5).
 */
function balanceText(type: AccountType, balance: CurrentBalance): string {
  if (balance.kind === BALANCE_KIND.unknown) {
    return ACCOUNTS_TEXT.balanceUnknown;
  }
  const amount = formatMoney(enteredBalance(type, balance.amount));
  return balance.asOf === null
    ? ACCOUNTS_TEXT.balanceStarting(amount)
    : ACCOUNTS_TEXT.balanceAsOf(amount, formatDayLabel(balance.asOf));
}

/**
 * @param provider - An account's provider, which an import sets to a profile's id.
 * @returns The profile's name, or what the person typed when no profile matches.
 */
function providerText(provider: string | null): string {
  return (
    profileOfProvider(provider, BUNDLED_PROFILES)?.name ?? provider ?? ACCOUNTS_TEXT.noProvider
  );
}

/**
 * Write what the list and the detail view show about an account. Without household settings, as
 * in a file with only Net worth on, the household facts say they are not tracked.
 * @param summary - The account and its detail.
 * @returns The text of each fact.
 */
export function accountTexts(summary: AccountSummary): AccountTexts {
  const { account, detail } = summary;
  const household = detail.household;
  return {
    type: ACCOUNT_TYPE_LABEL[account.type],
    dataThrough:
      detail.coveredThrough === null ? ACCOUNTS_TEXT.noData : formatDayLabel(detail.coveredThrough),
    ...(household === null
      ? {
          provider: ACCOUNTS_TEXT.notTracked,
          analysis: ACCOUNTS_TEXT.notTracked,
          treatment: ACCOUNTS_TEXT.notTracked,
        }
      : {
          provider: providerText(household.provider),
          analysis: household.includeInAnalysis ? ACCOUNTS_TEXT.included : ACCOUNTS_TEXT.excluded,
          treatment: TREATMENT_LABEL[household.transferTreatment],
        }),
    balanceLabel: isLiability(account.type) ? ACCOUNTS_TEXT.amountOwed : ACCOUNTS_TEXT.balance,
    balance: balanceText(account.type, detail.balance),
    status: ACCOUNTS_TEXT.status(
      detail.archived ? ACCOUNTS_TEXT.statusArchived : ACCOUNTS_TEXT.statusActive,
    ),
  };
}
