// ------------------------------
// transfer-matching.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createBudget, fixedClock, localDate, money, id, yearMonth } from '@folio/core';
import type { TransferMatch } from '@folio/core';
import type { TransferMatchLog } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import { createTransferMatching, type TransferSearch } from './transfer-matching.js';

const model = createBudget('Household 2027', fixedClock(localDate('2026-12-24')));
const LOCKED = yearMonth('2026-10');
const ROW = {
  accountId: id<'Account'>('ac000000-0000-4000-8000-000000000001'),
  date: localDate('2026-11-02'),
  description: 'Secret merchant',
  amount: money(123_456),
};
const side = {
  ref: { transactionId: id<'Transaction'>('dddddddd-0000-4000-8000-000000000001'), line: 0 },
  ...ROW,
};
const match: TransferMatch = {
  from: side,
  to: side,
  daysApart: 0,
  isBest: true,
  lockedMonth: null,
};

/**
 * @param search - The searches to run.
 * @returns The matching and what it logged.
 */
function setup(search: Partial<TransferSearch>) {
  const logged: (TransferMatchLog | null)[] = [];
  const fail = (): never => {
    throw new Error('Not expected');
  };
  const matching = createTransferMatching(
    {
      reportTransferMatch: (found) => {
        logged.push(found);
      },
    },
    { find: fail, seam: fail, ...search },
  );
  return { logged, matching };
}

describe('createTransferMatching', () => {
  describe('aSearch', () => {
    it('logsOnlyCountsAndTheTime', () => {
      const found = [match, { ...match, lockedMonth: LOCKED }];
      const { logged, matching } = setup({ find: () => found });
      expect(matching.find(model, [])).toBe(found);
      expect(logged).toMatchObject([{ suggested: 1, locked: 1 }]);
      expect(logged.map((line) => Object.keys(line ?? {}).length)).toEqual([3]);
    });
  });

  describe('theSameBudgetAskedAgain', () => {
    it('isSearchedAndLoggedOnceUntilItOrTheLocksChange', () => {
      const { logged, matching } = setup({ find: () => [match] });
      matching.find(model, []);
      matching.find(model, []);
      expect(logged).toHaveLength(1);
      matching.find(model, [LOCKED]);
      matching.find({ ...model }, [LOCKED]);
      expect(logged).toHaveLength(3);
    });
  });

  describe('aSearchThatFails', () => {
    it('logsItAndSuggestsNothing', () => {
      const { logged, matching } = setup({});
      expect(matching.find(model, [])).toEqual([]);
      expect(matching.seam(model, []).suggestTransfers([ROW, ROW])).toEqual([null, null]);
      expect(logged).toEqual([null, null]);
    });
  });
});
