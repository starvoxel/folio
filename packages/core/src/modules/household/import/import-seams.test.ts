// ------------------------------
// import-seams.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { id } from '../../../domain/id.js';
import { localDate } from '../../../domain/local-date.js';
import { money } from '../../../domain/money.js';
import { NULL_SEAMS } from './import-seams.js';

const ROW = {
  accountId: id<'Account'>('00000000-0000-4000-8000-000000000001'),
  date: localDate('2026-01-02'),
  description: 'Cafe',
  amount: money(-450),
};

describe('NULL_SEAMS', () => {
  describe('anyRow', () => {
    it('suggestsNoCategory', () => {
      expect(
        NULL_SEAMS.rules.suggestCategories([{ ...ROW, profileId: 'td', merchantCategory: null }]),
      ).toEqual([null]);
    });

    it('suggestsNoTransfer', () => {
      expect(NULL_SEAMS.transfers.suggestTransfers([ROW, ROW])).toEqual([null, null]);
    });
  });
});
