// ------------------------------
// pending-match.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Finds which of an account's pending transactions the rows of a file are the later version of
 * (I1.26), and which of its pending rows posted already. One to one, always with the same answer.
 */

import type { Id } from '../../../domain/id.js';
import { dayNumber, type LocalDate, type YearMonth } from '../../../domain/local-date.js';
import type { Money } from '../../../domain/money.js';
import { merchantKey } from './merchant-key.js';

/** What matching compares: a transaction already in the budget. */
export interface MatchCandidate {
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
}

/** A pending transaction of the account, as matching needs it. */
export interface HeldPending extends MatchCandidate {
  readonly id: Id<'Transaction'>;
  readonly isSplit: boolean;
  readonly isUncategorized: boolean;
  /** The day of the import that last listed it. */
  readonly seenOn: LocalDate;
  /** The locked month it is in, so it cannot change; null when open. */
  readonly lockedMonth: YearMonth | null;
  /** The locked month of a transfer's other side, which stops its amount from changing; or null. */
  readonly pairLockedMonth: YearMonth | null;
  /** The locked month of the other side of any decided pair, which stops its removal; or null. */
  readonly decisionLockedMonth: YearMonth | null;
}

/** A row of the file that may be a later version of a pending transaction. */
export interface MatchableRow extends MatchCandidate {
  readonly line: number;
}

/** The pending transaction a row would replace. */
export interface PendingMatch {
  readonly transactionId: Id<'Transaction'>;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
  /** Same amount and merchant, and no other candidate as close. */
  readonly isSure: boolean;
  /** The closed month that already counts it, so it cannot be replaced; null when open. */
  readonly lockedMonth: YearMonth | null;
  /** The closed month of its transfer's other side, which stops the new amount only; or null. */
  readonly pairLockedMonth: YearMonth | null;
  /** True when the pending transaction is split and the new amount changes the split. */
  readonly changesSplit: boolean;
  /** True when it has no category to keep, so the row's rule sets one (I1.14). */
  readonly isUncategorized: boolean;
}

/** One row beside one transaction it could be. */
interface Pair<T extends MatchCandidate> {
  readonly row: MatchableRow;
  readonly held: T;
  readonly days: number;
  /** True when both the amount and the merchant are the same. */
  readonly isExact: boolean;
}

/** A pair that was chosen. */
interface ChosenPair<T extends MatchCandidate> extends Pair<T> {
  readonly isSure: boolean;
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
  return new Map(choosePairs(rows, held, windowDays).map((pair) => [pair.row.line, matchOf(pair)]));
}

/**
 * Find every pending transaction that some row could be a later version of, chosen for it or not.
 * @param rows - The rows whose purchase is not settled for sure.
 * @param held - The account's pending transactions.
 * @param windowDays - How many days apart the two dates may be.
 * @returns The pending transactions.
 */
export function possiblyIn(
  rows: readonly MatchableRow[],
  held: readonly HeldPending[],
  windowDays: number,
): ReadonlySet<HeldPending> {
  return new Set(pairsOf(rows, held, windowDays).map((pair) => pair.held));
}

/**
 * Find the pending rows of an older file whose purchase has posted since, by the same rule.
 * @param rows - The pending rows.
 * @param posted - The account's posted transactions that no other row accounts for.
 * @param windowDays - How many days apart the two dates may be.
 * @returns The lines of the rows that surely match one, one to one.
 */
export function alreadyPosted(
  rows: readonly MatchableRow[],
  posted: readonly MatchCandidate[],
  windowDays: number,
): ReadonlySet<number> {
  const days = rows.map((row) => dayNumber(row.date));
  const first = days.reduce((a, b) => Math.min(a, b), Infinity) - windowDays;
  const last = days.reduce((a, b) => Math.max(a, b), -Infinity) + windowDays;
  // Years of history hold many rows of one merchant, so only those in reach are paired.
  const near = posted.filter(({ date }) => dayNumber(date) >= first && dayNumber(date) <= last);
  return new Set(
    choosePairs(rows, near, windowDays)
      .filter((pair) => pair.isSure)
      .map((pair) => pair.row.line),
  );
}

/**
 * @param rows - The rows.
 * @param held - The transactions.
 * @param windowDays - The window.
 * @returns The best pairs, each row and transaction in one at most.
 */
function choosePairs<T extends MatchCandidate>(
  rows: readonly MatchableRow[],
  held: readonly T[],
  windowDays: number,
): readonly ChosenPair<T>[] {
  const pairs = pairsOf(rows, held, windowDays);
  const byRow = groupBy(pairs, (pair) => pair.row);
  const byHeld = groupBy(pairs, (pair) => pair.held);
  const taken = new Set<MatchCandidate>();
  const chosen: ChosenPair<T>[] = [];
  for (const pair of pairs) {
    if (taken.has(pair.row) || taken.has(pair.held)) {
      continue;
    }
    const others = [...(byRow.get(pair.row) ?? []), ...(byHeld.get(pair.held) ?? [])].filter(
      (other) => !taken.has(other.row) && !taken.has(other.held),
    );
    chosen.push({ ...pair, isSure: pair.isExact && !hasRival(pair, others) });
    taken.add(pair.row).add(pair.held);
  }
  return chosen;
}

/**
 * @param rows - The rows.
 * @param held - The transactions.
 * @param windowDays - The window.
 * @returns Every pair that could be one transaction, best first. Sorting keeps ties in file order.
 */
function pairsOf<T extends MatchCandidate>(
  rows: readonly MatchableRow[],
  held: readonly T[],
  windowDays: number,
): readonly Pair<T>[] {
  const byAmount = groupBy(held, (candidate) => candidate.amount);
  const byMerchant = groupBy(held, (candidate) => merchantKey(candidate.description));
  return rows
    .flatMap((row) => {
      const sameAmount = byAmount.get(row.amount) ?? [];
      const sameMerchant = byMerchant.get(merchantKey(row.description)) ?? [];
      return [...new Set([...sameAmount, ...sameMerchant])].map((candidate): Pair<T> => ({
        row,
        held: candidate,
        days: Math.abs(dayNumber(row.date) - dayNumber(candidate.date)),
        isExact: sameAmount.includes(candidate) && sameMerchant.includes(candidate),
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
 * @returns True when another is as close. Two identical purchases are not rivals: either may settle
 *   either.
 */
function hasRival<T extends MatchCandidate>(pair: Pair<T>, others: readonly Pair<T>[]): boolean {
  const { row, held, days } = pair;
  return others.some(
    (other) =>
      other.isExact &&
      other.days === days &&
      (other.held.date !== held.date || other.row.date !== row.date),
  );
}

/**
 * @param pair - The chosen pair.
 * @returns The match.
 */
function matchOf(pair: ChosenPair<HeldPending>): PendingMatch {
  const { row, held, isSure } = pair;
  const changesAmount = row.amount !== held.amount;
  return {
    transactionId: held.id,
    date: held.date,
    description: held.description,
    amount: held.amount,
    isSure,
    lockedMonth: held.lockedMonth,
    pairLockedMonth: changesAmount ? held.pairLockedMonth : null,
    changesSplit: changesAmount && held.isSplit,
    isUncategorized: held.isUncategorized,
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
