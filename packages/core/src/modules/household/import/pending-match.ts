// ------------------------------
// pending-match.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Finds which of an account's pending transactions the rows of a file are the later version of
 * (I1.26), one to one and with the same answer every time.
 */

import type { Id } from '../../../domain/id.js';
import { dayNumber, type LocalDate, type YearMonth } from '../../../domain/local-date.js';
import type { Money } from '../../../domain/money.js';
import { merchantKey } from './merchant-key.js';

/** A pending transaction of the account, as matching needs it. */
export interface HeldPending {
  readonly id: Id<'Transaction'>;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
  readonly isSplit: boolean;
  /** The locked month it is in, so it cannot change; null when open. */
  readonly lockedMonth: YearMonth | null;
  /** The locked month of a transfer's other side, which stops its amount from changing; or null. */
  readonly pairLockedMonth: YearMonth | null;
}

/** A row of the file that may be a later version of a pending transaction. */
export interface MatchableRow {
  readonly line: number;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
}

/** The pending transaction a row would replace. */
export interface PendingMatch {
  readonly transactionId: Id<'Transaction'>;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
  /** Same amount and merchant, and no other candidate as close. */
  readonly isSure: boolean;
  /** The closed month that stops the replacement; null when it can be made. */
  readonly lockedMonth: YearMonth | null;
  /** True when the pending transaction is split and the new amount changes the split. */
  readonly changesSplit: boolean;
}

/** One row beside one pending transaction it could be. */
interface Pair {
  readonly row: MatchableRow;
  readonly held: HeldPending;
  readonly days: number;
  /** True when both the amount and the merchant are the same. */
  readonly isExact: boolean;
}

/**
 * Match rows with pending transactions: same sign, dates within the window, and the same amount or
 * merchant. Exact pairs come first, then the closest dates, then the order of the file.
 * @param rows - The rows, in file order.
 * @param held - The account's pending transactions, earliest imported first.
 * @param windowDays - How many days apart the two dates may be.
 * @returns The match of each row that has one, by the row's line.
 */
export function matchPending(
  rows: readonly MatchableRow[],
  held: readonly HeldPending[],
  windowDays: number,
): ReadonlyMap<number, PendingMatch> {
  const pairs = pairsOf(rows, held, windowDays);
  const byRow = groupBy(pairs, (pair) => pair.row);
  const byHeld = groupBy(pairs, (pair) => pair.held);
  const taken = new Set<MatchableRow | HeldPending>();
  const matches = new Map<number, PendingMatch>();
  for (const pair of pairs) {
    if (taken.has(pair.row) || taken.has(pair.held)) {
      continue;
    }
    const others = [...(byRow.get(pair.row) ?? []), ...(byHeld.get(pair.held) ?? [])].filter(
      (other) => !taken.has(other.row) && !taken.has(other.held),
    );
    matches.set(pair.row.line, matchOf(pair, others));
    taken.add(pair.row).add(pair.held);
  }
  return matches;
}

/**
 * @param rows - The rows.
 * @param held - The pending transactions.
 * @param windowDays - The window.
 * @returns Every pair that could be one transaction, best first. Sorting keeps ties in file order.
 */
function pairsOf(
  rows: readonly MatchableRow[],
  held: readonly HeldPending[],
  windowDays: number,
): readonly Pair[] {
  const byAmount = groupBy(held, (pending) => pending.amount);
  const byMerchant = groupBy(held, (pending) => merchantKey(pending.description));
  return rows
    .flatMap((row) => {
      const sameAmount = byAmount.get(row.amount) ?? [];
      const sameMerchant = byMerchant.get(merchantKey(row.description)) ?? [];
      return [...new Set([...sameAmount, ...sameMerchant])].map((pending): Pair => ({
        row,
        held: pending,
        days: Math.abs(dayNumber(row.date) - dayNumber(pending.date)),
        isExact: sameAmount.includes(pending) && sameMerchant.includes(pending),
      }));
    })
    .filter(
      (pair) =>
        pair.days <= windowDays && Math.sign(pair.row.amount) === Math.sign(pair.held.amount),
    )
    .sort((a, b) => Number(b.isExact) - Number(a.isExact) || a.days - b.days);
}

/**
 * @param pair - The chosen pair.
 * @param others - The pairs still possible for either side, itself included.
 * @returns The match. Two identical purchases are not rivals: either may settle either.
 */
function matchOf(pair: Pair, others: readonly Pair[]): PendingMatch {
  const { row, held, days, isExact } = pair;
  const hasRival = others.some(
    (other) =>
      other.isExact &&
      other.days === days &&
      (other.held.date !== held.date || other.row.date !== row.date),
  );
  const changesAmount = row.amount !== held.amount;
  return {
    transactionId: held.id,
    date: held.date,
    description: held.description,
    amount: held.amount,
    isSure: isExact && !hasRival,
    lockedMonth: held.lockedMonth ?? (changesAmount ? held.pairLockedMonth : null),
    changesSplit: changesAmount && held.isSplit,
  };
}

/**
 * @param items - The items.
 * @param keyOf - Gives an item's group.
 * @returns The items of each group, in their order.
 */
function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): ReadonlyMap<K, readonly T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return groups;
}
