// ------------------------------
// starting-balance.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Dates an account's starting balance once the account has posted transactions (S1.5). */

import type { BudgetModel } from '../../budget/model.js';
import { PART_KIND, type ChangePart } from '../../commands/change-set.js';
import type { Id } from '../../domain/id.js';
import { dayBefore, yearMonthOf, type LocalDate } from '../../domain/local-date.js';

/**
 * Date a starting balance that has no date: the day before the first posted transaction. Pending
 * ones do not count, since they are in no balance.
 * @param model - The model.
 * @param accountId - The account.
 * @param posted - The dates of the posted transactions it gains.
 * @returns The change, in the first date's month so undo after it closed keeps both; or none.
 */
export function startingBalanceParts(
  model: BudgetModel,
  accountId: Id<'Account'>,
  posted: readonly LocalDate[],
): readonly ChangePart[] {
  const firstDate = [...posted].sort()[0];
  const index = model.accounts.findIndex((account) => account.id === accountId);
  const account = model.accounts[index];
  if (account?.startingBalance?.on !== null || firstDate === undefined) {
    return [];
  }
  const startingBalance = { ...account.startingBalance, on: dayBefore(firstDate) };
  return [
    {
      kind: PART_KIND.account,
      scope: yearMonthOf(firstDate),
      before: { index, value: account },
      after: { index, value: { ...account, startingBalance } },
    },
  ];
}
