// ------------------------------
// name-list.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { BUNDLED_PROFILES } from './bundled-profiles.js';
import { formatNameList, parseNameList } from './name-list.js';
import { layoutColumns } from './provider-profile.js';

describe('parseNameList', () => {
  describe('aPastedHeaderLine', () => {
    it('splitsAtItsOwnDelimiterOutsideQuotes', () => {
      expect(parseNameList('Date,"Amount, CAD" ,Balance\n1,2,3')).toEqual([
        'Date',
        'Amount, CAD',
        'Balance',
      ]);
      expect(parseNameList('Date;Amount')).toEqual(['Date', 'Amount']);
    });
  });

  describe('aLineWithNothingInIt', () => {
    it('hasNoNames', () => {
      expect(parseNameList('')).toEqual([]);
      expect(parseNameList('  \n')).toEqual(['']);
    });
  });
});

describe('formatNameList', () => {
  describe('anyNames', () => {
    it('readBackTheSame', () => {
      const lists = [
        ...BUNDLED_PROFILES.map((profile) => layoutColumns(profile.layout)),
        ['Only one'],
        ['Amount, CAD', 'The "real" date', 'a;b', 'c'],
      ];
      for (const names of lists) {
        expect(parseNameList(formatNameList(names))).toEqual(names);
      }
    });
  });
});
