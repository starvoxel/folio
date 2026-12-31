// ------------------------------
// missing-pending.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-31
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { id } from '../../../domain/id.js';
import { localDate, yearMonth } from '../../../domain/local-date.js';
import { money } from '../../../domain/money.js';
import { missingPending, relistedPending, type ClearingInput } from './missing-pending.js';
import type { HeldPending } from './pending-match.js';

const DECEMBER = yearMonth('2026-12');

const HELD: HeldPending = {
  id: id<'Transaction'>('00000000-0000-4000-8000-0000000000a1'),
  date: localDate('2026-12-03'),
  description: 'Fuel Stop Hold',
  amount: money(-10_000),
  isSplit: false,
  isUncategorized: false,
  seenOn: localDate('2026-12-04'),
  lockedMonth: null,
  pairLockedMonth: null,
  decisionLockedMonth: null,
};

const dates = ['2026-12-01', '2026-12-08'].map(localDate);

/**
 * @param changes - What differs from a newer file, imported six days after the last one.
 * @returns How many pending transactions it clears.
 */
function clearedBy(changes: Partial<ClearingInput> = {}): number {
  return missingPending({
    absent: [HELD],
    dates,
    postedDates: dates,
    pendingUnread: 0,
    coveredThrough: localDate('2026-12-02'),
    importedOn: localDate('2026-12-10'),
    clearDays: 5,
    ...changes,
  }).length;
}

describe('missingPending', () => {
  describe('oneLastListedLongerAgoThanTheClearingTime', () => {
    it('isCleared', () => {
      expect(clearedBy()).toBe(1);
      expect(clearedBy({ coveredThrough: null })).toBe(1);
    });
  });

  describe('oneListedWithinTheClearingTime', () => {
    it('staysThroughTheLastDay', () => {
      expect(clearedBy({ importedOn: localDate('2026-12-09') })).toBe(0);
      expect(clearedBy({ clearDays: 6 })).toBe(0);
    });

    it('staysWhenTheClockWentBack', () => {
      expect(clearedBy({ importedOn: localDate('2026-11-01'), clearDays: 0 })).toBe(0);
    });
  });

  describe('clearingTurnedOff', () => {
    it('clearsNothing', () => {
      expect(clearedBy({ clearDays: null })).toBe(0);
    });
  });

  describe('aFileWhoseDatesDoNotReachIt', () => {
    it('clearsNothing', () => {
      expect(clearedBy({ dates: [localDate('2026-12-04'), localDate('2026-12-08')] })).toBe(0);
      expect(clearedBy({ dates: [localDate('2026-12-01'), localDate('2026-12-02')] })).toBe(0);
      expect(clearedBy({ dates: [] })).toBe(0);
    });
  });

  describe('aFileOlderThanTheAccountsData', () => {
    it('clearsNothing', () => {
      expect(clearedBy({ coveredThrough: localDate('2026-12-08') })).toBe(1);
      expect(clearedBy({ coveredThrough: localDate('2026-12-09') })).toBe(0);
      expect(clearedBy({ postedDates: [] })).toBe(0);
    });
  });

  describe('aFileWithAPendingRowThatCouldNotBeRead', () => {
    it('clearsNothingSinceTheRowMayBeIt', () => {
      expect(clearedBy({ pendingUnread: 1 })).toBe(0);
    });
  });

  describe('oneThatAClosedMonthHolds', () => {
    it('stays', () => {
      expect(clearedBy({ absent: [{ ...HELD, lockedMonth: DECEMBER }] })).toBe(0);
      expect(clearedBy({ absent: [{ ...HELD, decisionLockedMonth: DECEMBER }] })).toBe(0);
    });
  });
});

describe('relistedPending', () => {
  describe('oneListedOnAnEarlierDay', () => {
    it('isMovedOnUnlessItsMonthIsClosed', () => {
      const today = localDate('2026-12-05');
      expect(relistedPending([HELD], today)).toEqual([HELD.id]);
      expect(relistedPending([HELD], HELD.seenOn)).toEqual([]);
      expect(relistedPending([{ ...HELD, lockedMonth: DECEMBER }], today)).toEqual([]);
    });
  });
});
