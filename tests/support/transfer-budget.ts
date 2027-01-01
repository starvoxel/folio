// ------------------------------
// transfer-budget.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A budget with two invented accounts whose transactions make every kind of transfer. */

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { createBudget } from '../../packages/core/src/budget/create-budget.js';
import { COMMAND_KIND } from '../../packages/core/src/commands/command-kind.js';
import { fixedClock } from '../../packages/core/src/domain/clock.js';
import { id, type Id } from '../../packages/core/src/domain/id.js';
import { localDate } from '../../packages/core/src/domain/local-date.js';
import { money, moneyToDecimalString } from '../../packages/core/src/domain/money.js';
import type { Transaction } from '../../packages/core/src/modules/household/transaction.js';
import { inventedTransaction } from './invented-transactions.js';
import { run } from './run-command.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';

/** The accounts of the transfer budget. */
export const TRANSFER_ACCOUNT = {
  chequing: { id: id<'Account'>('ac000000-0000-4000-8000-000000000001'), name: 'Everyday' },
  savings: { id: id<'Account'>('ac000000-0000-4000-8000-000000000002'), name: 'Rainy day' },
} as const;

/**
 * @param n - Tells the transaction from the others.
 * @param accountId - Its account.
 * @param day - Its date.
 * @param cents - Its amount.
 * @param description - Its description.
 * @returns A transaction of one line.
 */
function transaction(
  n: number,
  accountId: Id<'Account'>,
  day: string,
  cents: number,
  description: string,
): Transaction {
  const base = { ...inventedTransaction(n, accountId, localDate(day)), description };
  const amount = money(cents);
  return { ...base, amount, lines: base.lines.map((line) => ({ ...line, amount })) };
}

/** The transactions, by what they are for. */
export const TRANSFER_TRANSACTION = {
  sent: transaction(1, TRANSFER_ACCOUNT.chequing.id, '2026-11-03', -50_000, 'To savings'),
  /** The other side of `sent`. */
  received: transaction(2, TRANSFER_ACCOUNT.savings.id, '2026-11-04', 50_000, 'Deposit'),
  /** Opposite of `sent` too, but further away. */
  receivedLater: transaction(3, TRANSFER_ACCOUNT.savings.id, '2026-11-06', 50_000, 'Gift'),
  /** Money out with no other side. */
  rent: transaction(4, TRANSFER_ACCOUNT.chequing.id, '2026-11-01', -120_000, 'Rent'),
  /** Too far from its other side to be suggested. */
  sentEarly: transaction(5, TRANSFER_ACCOUNT.chequing.id, '2026-08-01', -7_500, 'Moved out'),
  receivedLate: transaction(6, TRANSFER_ACCOUNT.savings.id, '2026-11-20', 7_500, 'Moved in'),
} as const;

/** @returns The budget, with nothing decided. */
export function transferBudget(): BudgetModel {
  const withAccounts = Object.values(TRANSFER_ACCOUNT).reduce(
    (model, account) =>
      run(model, { kind: COMMAND_KIND.addAccount, ...account, type: 'savings', household: {} }),
    createBudget('Household 2027', fixedClock(localDate('2026-11-30')), SHIPPED_REGISTRY),
  );
  return { ...withAccounts, transactions: Object.values(TRANSFER_TRANSACTION) };
}

/**
 * Write the transactions of one account as an EQ Bank file.
 * @param accountId - The account.
 * @returns The file's text.
 */
export function bankFileOf(accountId: Id<'Account'>): string {
  const lines = Object.values(TRANSFER_TRANSACTION)
    .filter((row) => row.accountId === accountId)
    .map(({ date, description, amount }) => {
      const dollars = moneyToDecimalString(money(Math.abs(amount)));
      return `${date},${description},${amount < 0 ? '-' : ''}$${dollars},$5000.00`;
    });
  return ['Transfer date,Description,Amount,Balance', ...lines, ''].join('\n');
}
