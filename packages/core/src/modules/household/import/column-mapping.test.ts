// ------------------------------
// column-mapping.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { unwrapResult } from '../../../support/result.js';
import { SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { profileFromMapping, type ColumnMapping } from './column-mapping.js';
import { readCsv } from './csv-reader.js';
import { DETECTION_KIND, detectProvider } from './detect-provider.js';
import { AMOUNT_KIND, DATE_FORMAT, MONEY_OUT_SIGN } from './provider-profile.js';

const UNKNOWN_CSV = 'When,What,How much,  ,When\n2026-01-02,Cafe,-1.00,,x\n';
const table = unwrapResult(readCsv(UNKNOWN_CSV));
const IDENTITY = { id: 'mapped-1', name: 'My credit union' };
const MAPPING: ColumnMapping = {
  columns: {
    date: { column: 'When', format: DATE_FORMAT.isoDate },
    description: ['What'],
    amount: { kind: AMOUNT_KIND.signed, column: 'How much', moneyOut: MONEY_OUT_SIGN.negative },
  },
};

describe('profileFromMapping', () => {
  describe('validMapping', () => {
    it('detectsAllNamedColumnsOnce', () => {
      const result = profileFromMapping(table, MAPPING, IDENTITY);
      expect(result.ok && 'headers' in result.value.layout && result.value.layout.headers).toEqual([
        'When',
        'What',
        'How much',
      ]);
    });

    it('detectsTheSameFileAfterwards', () => {
      const profile = unwrapResult(profileFromMapping(table, MAPPING, IDENTITY));
      expect(detectProvider(table, [SIGNED_PROFILE, profile])).toEqual({
        kind: DETECTION_KIND.matched,
        profile,
        alternatives: [],
      });
    });
  });

  describe('columnNotInFile', () => {
    it('returnsAnIssue', () => {
      const mapping = { ...MAPPING, columns: { ...MAPPING.columns, balance: 'Balance' } };
      expect(profileFromMapping(table, mapping, IDENTITY).ok).toBe(false);
    });
  });

  describe('emptyName', () => {
    it('returnsAnIssue', () => {
      expect(profileFromMapping(table, MAPPING, { ...IDENTITY, name: ' ' }).ok).toBe(false);
    });
  });
});
