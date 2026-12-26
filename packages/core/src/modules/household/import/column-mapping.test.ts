// ------------------------------
// column-mapping.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { DEBIT_CREDIT_CSV } from '#tests/support/csv-import-profiles.js';
import { unwrapResult } from '../../../support/result.js';
import { fileColumns, SAMPLE_ROWS, seemsToNameColumns } from './column-mapping.js';
import { readCsv, type CsvTable } from './csv-reader.js';

const NAMED = 'When,How  much,When,\n2026-01-02,-1.00,x,y\n2026-01-03,2.00,x,y\n';
const UNNAMED = '2026-01-02,Cafe,-1.00\n2026-01-03,Shop,2.00\n';

/**
 * @param text - The file's text.
 * @returns The file, split.
 */
function tableOf(text: string): CsvTable {
  return unwrapResult(readCsv(text));
}

/**
 * @param position - A column's place.
 * @returns A name for it.
 */
function placeName(position: number): string {
  return `Column ${String(position)}`;
}

describe('seemsToNameColumns', () => {
  describe('aFirstLineOfText', () => {
    it('isTrue', () => {
      expect(seemsToNameColumns(tableOf(NAMED))).toBe(true);
    });
  });

  describe('aFirstLineWithADateOrAnAmount', () => {
    it('isFalse', () => {
      expect(seemsToNameColumns(tableOf(UNNAMED))).toBe(false);
      expect(seemsToNameColumns(tableOf('Jan 2,-1.00\nJan 3,2.00\n'))).toBe(false);
    });
  });

  describe('otherTextAboveTheColumns', () => {
    it('isTrue', () => {
      expect(seemsToNameColumns(tableOf(DEBIT_CREDIT_CSV))).toBe(true);
    });
  });
});

describe('fileColumns', () => {
  describe('aFileThatNamesThem', () => {
    it('listsEachNameOnceWithItsFirstCells', () => {
      expect(fileColumns(tableOf(NAMED), true, placeName)).toEqual([
        { name: 'When', samples: ['2026-01-02', '2026-01-03'] },
        { name: 'How much', samples: ['-1.00', '2.00'] },
      ]);
    });
  });

  describe('aFileThatDoesNot', () => {
    it('namesThemByPlaceAndSamplesTheFirstLineToo', () => {
      const [first] = fileColumns(tableOf(UNNAMED), false, placeName);
      expect(first).toEqual({ name: 'Column 1', samples: ['2026-01-02', '2026-01-03'] });
    });
  });

  describe('aLongFile', () => {
    it('samplesOnlyTheFirstRows', () => {
      const long = `A,B\n${'1,2\n'.repeat(SAMPLE_ROWS + 1)}`;
      expect(fileColumns(tableOf(long), true, placeName)[0]?.samples).toHaveLength(SAMPLE_ROWS);
    });
  });
});
