// ------------------------------
// suggest-pairs.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Transfer pair suggestion (T1.1, T1.10): finds equal and opposite amounts on two of our accounts
 * within a few days. Suggestions are worked out each time and never stored.
 */

import type { BudgetModel } from '../../budget/model.js';
import type { Id } from '../../domain/id.js';
import { dayNumber, type LocalDate } from '../../domain/local-date.js';
import type { Money } from '../../domain/money.js';
import type { LineRef } from './transaction.js';

/** What the search needs to know about a line, whether it is in the file or being imported. */
export interface PairableLine {
  readonly accountId: Id<'Account'>;
  readonly date: LocalDate;
  readonly amount: Money;
}

/** A line of the file that could be one side of a transfer. */
export interface FileLine extends PairableLine {
  readonly ref: LineRef;
}

/** Two lines that look like one transfer. */
export interface PairSuggestion<L extends PairableLine> {
  /** The side the money left. */
  readonly from: L;
  /** The side it reached. */
  readonly to: L;
  readonly daysApart: number;
  /** False when a side has a closer match, so this one is only an alternative (T1.10). */
  readonly isBest: boolean;
}

/** What a search runs over. */
export interface PairSearch<L extends PairableLine> {
  /** The lines nothing was decided about, earliest imported first, which breaks ties. */
  readonly lines: readonly L[];
  readonly windowDays: number;
  /** True for two lines the household said are not a transfer. */
  readonly isDismissed: (from: L, to: L) => boolean;
}

/** A line with its place in the import order and its day as a number. */
interface Placed<L> {
  readonly line: L;
  readonly order: number;
  readonly day: number;
}

/** Lines of one size, by the way the money went. */
interface SameSize<L> {
  readonly out: Placed<L>[];
  /** Sorted by day before it is searched. */
  readonly in: Placed<L>[];
}

/** Two lines that match, before the best of each line is chosen. */
interface Match<L> {
  readonly from: Placed<L>;
  readonly to: Placed<L>;
  readonly daysApart: number;
}

/**
 * Suggest pairs. Each line is in at most one best suggestion: the closest dates win, and a tie goes
 * to the earlier-imported line.
 * @param search - The lines, the window and what was dismissed.
 * @returns Every match, closest first, so the same input always gives the same list.
 */
export function suggestPairs<L extends PairableLine>(
  search: PairSearch<L>,
): readonly PairSuggestion<L>[] {
  const matches = [...bySize(search.lines).values()]
    .flatMap((group) => matchesIn(group, search))
    .sort(closestFirst);
  const taken = new Set<number>();
  return matches.map(({ from, to, daysApart }) => {
    const isBest = !taken.has(from.order) && !taken.has(to.order);
    if (isBest) {
      taken.add(from.order).add(to.order);
    }
    return { from: from.line, to: to.line, daysApart, isBest };
  });
}

/**
 * List the lines of the file that may be suggested: confirmed fraud is no transfer.
 * @param model - The model.
 * @param isDecided - True for a line that is already paired or marked as a transfer out.
 * @returns The lines, earliest imported first.
 */
export function undecidedLines(
  model: BudgetModel,
  isDecided: (ref: LineRef) => boolean,
): readonly FileLine[] {
  return model.transactions
    .filter((transaction) => transaction.fraud === null)
    .flatMap(({ id, accountId, date, lines }) =>
      lines.map(({ amount }, line) => ({
        ref: { transactionId: id, line },
        accountId,
        date,
        amount,
      })),
    )
    .filter((line) => !isDecided(line.ref));
}

/**
 * @param lines - The lines, earliest imported first.
 * @returns Them grouped by size, each group split by direction; a line of zero moves nothing.
 */
function bySize<L extends PairableLine>(lines: readonly L[]): ReadonlyMap<number, SameSize<L>> {
  const groups = new Map<number, SameSize<L>>();
  lines.forEach((line, order) => {
    if (line.amount === 0) {
      return;
    }
    const size = Math.abs(line.amount);
    const group = groups.get(size) ?? { out: [], in: [] };
    groups.set(size, group);
    (line.amount < 0 ? group.out : group.in).push({ line, order, day: dayNumber(line.date) });
  });
  return groups;
}

/**
 * @param group - Lines of one size.
 * @param search - The window and what was dismissed.
 * @returns Every pair of them that could be a transfer.
 */
function matchesIn<L extends PairableLine>(
  group: SameSize<L>,
  search: PairSearch<L>,
): readonly Match<L>[] {
  const arrivals = group.in.sort((a, b) => a.day - b.day);
  return group.out.flatMap((from) => {
    const matches: Match<L>[] = [];
    for (
      let at = firstFrom(arrivals, from.day - search.windowDays);
      at < arrivals.length;
      at += 1
    ) {
      const to = arrivals[at];
      if (to === undefined || to.day > from.day + search.windowDays) {
        break;
      }
      if (to.line.accountId !== from.line.accountId && !search.isDismissed(from.line, to.line)) {
        matches.push({ from, to, daysApart: Math.abs(to.day - from.day) });
      }
    }
    return matches;
  });
}

/**
 * @param sorted - Lines in day order.
 * @param day - A day number.
 * @returns The position of the first line on or after that day.
 */
function firstFrom(sorted: readonly Placed<unknown>[], day: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((sorted[middle]?.day ?? day) < day) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/**
 * Order matches by days apart, then by the earlier-imported line of each, then by the later one.
 * @param a - One match.
 * @param b - Another.
 * @returns Below zero when `a` comes first.
 */
function closestFirst(a: Match<unknown>, b: Match<unknown>): number {
  const earlier = (match: Match<unknown>): number => Math.min(match.from.order, match.to.order);
  const later = (match: Match<unknown>): number => Math.max(match.from.order, match.to.order);
  return a.daysApart - b.daysApart || earlier(a) - earlier(b) || later(a) - later(b);
}
