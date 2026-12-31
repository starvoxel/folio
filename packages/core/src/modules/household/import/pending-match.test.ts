// ------------------------------
// pending-match.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { id } from '../../../domain/id.js';
import { localDate, yearMonth } from '../../../domain/local-date.js';
import { money } from '../../../domain/money.js';
import { DEFAULT_PENDING_DAYS } from '../household-preferences.js';
import { matchPending, type HeldPending, type MatchableRow } from './pending-match.js';

const NOVEMBER = yearMonth('2026-11');

/**
 * @param number - Makes the id.
 * @param day - The day of December 2026, two digits.
 * @param description - The merchant.
 * @param cents - The amount.
 * @returns A pending transaction in an open month.
 */
function held(number: number, day: string, description: string, cents: number): HeldPending {
  return {
    id: id<'Transaction'>(`00000000-0000-4000-8000-00000000000${String(number)}`),
    date: localDate(`2026-12-${day}`),
    description,
    amount: money(cents),
    isSplit: false,
    isUncategorized: false,
    seenOn: localDate('2026-12-31'),
    lockedMonth: null,
    pairLockedMonth: null,
    decisionLockedMonth: null,
  };
}

/**
 * @param line - Its line.
 * @param day - The day of December 2026, two digits.
 * @param description - The merchant.
 * @param cents - The amount.
 * @returns A row of the file.
 */
function row(line: number, day: string, description: string, cents: number): MatchableRow {
  return { line, date: localDate(`2026-12-${day}`), description, amount: money(cents) };
}

/**
 * Match and say who got whom.
 * @param rows - The rows.
 * @param pending - The pending transactions.
 * @param days - The window.
 * @returns For each match, the row's line, the pending transaction's place and whether it is sure.
 */
function matched(
  rows: readonly MatchableRow[],
  pending: readonly HeldPending[],
  days = DEFAULT_PENDING_DAYS,
): readonly (readonly [number, number, boolean])[] {
  return [...matchPending(rows, pending, days)].map(([line, match]) => [
    line,
    pending.findIndex((other) => other.id === match.transactionId),
    match.isSure,
  ]);
}

describe('matchPending', () => {
  describe('nothingToMatch', () => {
    it('returnsNoMatch', () => {
      expect(matchPending([], [held(1, '03', 'Cafe', -450)], DEFAULT_PENDING_DAYS).size).toBe(0);
      expect(matchPending([row(2, '03', 'Cafe', -450)], [], DEFAULT_PENDING_DAYS).size).toBe(0);
    });
  });

  describe('theSameAmountAndMerchant', () => {
    it('isSureWhateverTheCaseAndSpacing', () => {
      expect(
        matched([row(2, '05', 'CORNER  cafe', -450)], [held(1, '03', 'Corner Cafe', -450)]),
      ).toEqual([[2, 0, true]]);
    });
  });

  describe('onlyTheAmountOrTheMerchant', () => {
    it('isPossible', () => {
      const pending = [held(1, '03', 'Bistro', -4_000), held(2, '03', 'AMZN HOLD', -1_999)];
      const rows = [row(2, '04', 'Bistro', -4_800), row(3, '04', 'Amazon Marketplace', -1_999)];
      expect(matched(rows, pending)).toEqual([
        [2, 0, false],
        [3, 1, false],
      ]);
    });
  });

  describe('theOppositeSign', () => {
    it('isNoMatch', () => {
      expect(matched([row(2, '03', 'Shop', 450)], [held(1, '03', 'Shop', -450)])).toEqual([]);
    });
  });

  describe('theEdgeOfTheWindow', () => {
    it('matchesOnTheLastDayAndNotAfterIt', () => {
      const pending = [held(1, '03', 'Cafe', -450)];
      expect(matched([row(2, '05', 'Cafe', -450)], pending, 2)).toHaveLength(1);
      expect(matched([row(2, '06', 'Cafe', -450)], pending, 2)).toHaveLength(0);
    });
  });

  describe('twoIdenticalPurchases', () => {
    it('matchOneToOneAndSurely', () => {
      const pending = [held(1, '03', 'Cafe', -450), held(2, '03', 'Cafe', -450)];
      const rows = [row(2, '04', 'Cafe', -450), row(3, '04', 'Cafe', -450)];
      expect(matched(rows, pending)).toEqual([
        [2, 0, true],
        [3, 1, true],
      ]);
    });

    it('settleOnlyOneWithOneRow', () => {
      const pending = [held(1, '03', 'Cafe', -450), held(2, '03', 'Cafe', -450)];
      expect(matched([row(2, '04', 'Cafe', -450)], pending)).toEqual([[2, 0, true]]);
    });
  });

  describe('twoPurchasesOnDifferentDays', () => {
    it('goToTheirOwnDay', () => {
      const pending = [held(1, '03', 'Cafe', -450), held(2, '06', 'Cafe', -450)];
      const rows = [row(2, '06', 'Cafe', -450), row(3, '03', 'Cafe', -450)];
      expect(matched(rows, pending)).toEqual([
        [2, 1, true],
        [3, 0, true],
      ]);
    });

    it('areOnlyPossibleWhenEquallyFarFromTheRow', () => {
      const pending = [held(1, '03', 'Cafe', -450), held(2, '07', 'Cafe', -450)];
      expect(matched([row(2, '05', 'Cafe', -450)], pending)).toEqual([[2, 0, false]]);
    });
  });

  describe('anExactMatchFurtherAway', () => {
    it('beatsACloserPossibleOne', () => {
      const pending = [held(1, '05', 'Cafe', -500), held(2, '01', 'Cafe', -450)];
      expect(matched([row(2, '05', 'Cafe', -450)], pending)).toEqual([[2, 1, true]]);
    });
  });

  describe('aTransferWhoseOtherSideIsLocked', () => {
    it('stopsOnlyAChangeOfAmount', () => {
      const pending = [{ ...held(1, '03', 'Move', -450), pairLockedMonth: NOVEMBER }];
      const lockOf = (cents: number) =>
        matchPending([row(2, '03', 'Move', cents)], pending, 0).get(2)?.pairLockedMonth;
      expect([lockOf(-450), lockOf(-500)]).toEqual([null, NOVEMBER]);
    });
  });

  describe('aSplitTransaction', () => {
    it('saysWhenTheNewAmountChangesTheSplit', () => {
      const pending = [{ ...held(1, '03', 'Shop', -450), isSplit: true }];
      const changes = (cents: number) =>
        matchPending([row(2, '03', 'Shop', cents)], pending, 0).get(2)?.changesSplit;
      expect([changes(-450), changes(-500)]).toEqual([false, true]);
    });
  });
});
