// ------------------------------
// pending-transactions.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Reads the pending transactions of a budget: which an account has, which never posted (I1.27), and
 * what import matching needs to know of them.
 */

import type { BudgetModel } from '../../budget/model.js';
import type { Id } from '../../domain/id.js';
import { dayNumber, yearMonthOf, type LocalDate, type YearMonth } from '../../domain/local-date.js';
import { accountActivity, coveredThrough } from './account-balance.js';
import type { HeldPending } from './import/pending-match.js';
import { TRANSFER_DECISION, type TransferDecision } from './transfer-decision.js';
import { isUncategorized, type Transaction } from './transaction.js';

/** A pending transaction and whether it should have posted by now. */
export interface PendingTransaction {
  readonly transaction: Transaction;
  readonly isUnresolved: boolean;
}

/**
 * Tell whether a pending transaction should have posted by now (I1.27). It is worked out, never
 * stored, so changing the waiting time or importing more data changes the answer.
 * @param date - The transaction's date.
 * @param through - How far the account's posted data runs, or null with none.
 * @param waitDays - The household's waiting time.
 * @returns True when the data runs more than that many days past the date.
 */
export function isUnresolvedAt(
  date: LocalDate,
  through: LocalDate | null,
  waitDays: number,
): boolean {
  return through !== null && dayNumber(through) - dayNumber(date) > waitDays;
}

/**
 * List an account's pending transactions.
 * @param model - The model.
 * @param accountId - The account.
 * @returns Each with whether it is unresolved, earliest date first.
 */
export function pendingTransactions(
  model: BudgetModel,
  accountId: Id<'Account'>,
): readonly PendingTransaction[] {
  const through = coveredThrough(accountActivity(model, accountId));
  const { pendingWaitDays } = model.householdPreferences;
  return model.transactions
    .filter((transaction) => transaction.pending && transaction.accountId === accountId)
    .sort((a, b) => dayNumber(a.date) - dayNumber(b.date))
    .map((transaction) => ({
      transaction,
      isUnresolved: isUnresolvedAt(transaction.date, through, pendingWaitDays),
    }));
}

/**
 * Describe an account's pending transactions to import matching.
 * @param model - The model.
 * @param accountId - The account.
 * @param lockedMonths - The months that are locked.
 * @returns The transactions, earliest imported first.
 */
export function heldPending(
  model: BudgetModel,
  accountId: Id<'Account'>,
  lockedMonths: readonly YearMonth[],
): readonly HeldPending[] {
  const lockedMonthOf = (transaction: Transaction | undefined): YearMonth | null => {
    const month = transaction === undefined ? null : yearMonthOf(transaction.date);
    return month !== null && lockedMonths.includes(month) ? month : null;
  };
  const pending = model.transactions.filter(
    (transaction) => transaction.pending && transaction.accountId === accountId,
  );
  // A new amount may remove a split's line, and a dismissed pair's decision with it.
  const amountLocks = pairLocksOf(
    model,
    lockedMonthOf,
    (kind, line) => kind === TRANSFER_DECISION.confirmed || line > 0,
  );
  const removalLocks = pairLocksOf(model, lockedMonthOf, () => true);
  return pending.map((transaction) => ({
    id: transaction.id,
    date: transaction.date,
    description: transaction.description,
    amount: transaction.amount,
    isSplit: transaction.lines.length > 1,
    isUncategorized: isUncategorized(transaction),
    seenOn: transaction.pendingSeenOn ?? transaction.date,
    lockedMonth: lockedMonthOf(transaction),
    pairLockedMonth: amountLocks.get(transaction.id) ?? null,
    decisionLockedMonth: removalLocks.get(transaction.id) ?? null,
  }));
}

/**
 * @param model - The model.
 * @param lockedMonthOf - Gives the locked month a transaction is in, or null.
 * @param counts - Tells whether a pair of this kind counts for the side on this line.
 * @returns For each side of a pair whose other side is locked, that other side's month.
 */
function pairLocksOf(
  model: BudgetModel,
  lockedMonthOf: (transaction: Transaction | undefined) => YearMonth | null,
  counts: (kind: TransferDecision['kind'], line: number) => boolean,
): ReadonlyMap<Id<'Transaction'>, YearMonth> {
  const byId = new Map(model.transactions.map((transaction) => [transaction.id, transaction]));
  const locks = new Map<Id<'Transaction'>, YearMonth>();
  for (const decision of model.transfers) {
    if (decision.kind !== TRANSFER_DECISION.markedOut) {
      const [from, to] = [decision.from.transactionId, decision.to.transactionId];
      const fromMonth = lockedMonthOf(byId.get(from));
      const toMonth = lockedMonthOf(byId.get(to));
      if (toMonth !== null && counts(decision.kind, decision.from.line)) {
        locks.set(from, toMonth);
      }
      if (fromMonth !== null && counts(decision.kind, decision.to.line)) {
        locks.set(to, fromMonth);
      }
    }
  }
  return locks;
}
