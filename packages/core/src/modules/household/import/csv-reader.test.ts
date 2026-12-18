// ------------------------------
// csv-reader.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { readCsv, detectDelimiter } from './csv-reader.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { MAX_CSV_ROWS, MAX_LEADING_RECORDS } from './import-limits.js';

const SIMPLE = 'Date,Description,Amount\n2026-01-02,Coffee,-4.50\n2026-01-03,Pay,100.00\n';

describe('readCsv', () => {
  describe('simpleFile', () => {
    it('splitsHeaderAndRows', () => {
      const result = readCsv(SIMPLE);
      expect(result.ok && result.value.header.fields).toEqual(['Date', 'Description', 'Amount']);
      expect(result.ok && result.value.rows.map((row) => row.fields[1])).toEqual(['Coffee', 'Pay']);
    });

    it('keepsLineAndRawText', () => {
      const result = readCsv(SIMPLE);
      expect(result.ok && result.value.rows[0]).toEqual({
        line: 2,
        fields: ['2026-01-02', 'Coffee', '-4.50'],
        raw: '2026-01-02,Coffee,-4.50',
      });
    });
  });

  describe('crlfLineBreaks', () => {
    it('leavesNoCarriageReturnInFields', () => {
      const result = readCsv('A,B\r\n1,2\r\n');
      expect(result.ok && result.value.rows[0]?.fields).toEqual(['1', '2']);
    });
  });

  describe('quotedFields', () => {
    it('keepsDelimitersAndNewlinesInside', () => {
      const result = readCsv('A,B\n"x, y","line one\nline two"\n3,4\n');
      expect(result.ok && result.value.rows[0]?.fields).toEqual(['x, y', 'line one\nline two']);
    });

    it('turnsDoubledQuotesIntoOne', () => {
      const result = readCsv('A,B\n"say ""hi""",2\n');
      expect(result.ok && result.value.rows[0]?.fields[0]).toBe('say "hi"');
    });

    it('countsLinesInsideQuotes', () => {
      const result = readCsv('A,B\n"a\r\nb",1\n2,3\n');
      expect(result.ok && result.value.rows.map((row) => row.line)).toEqual([2, 4]);
    });
  });

  describe('preambleBeforeHeader', () => {
    it('separatesThePreamble', () => {
      const result = readCsv('Account statement\nAccount,123\n\nDate,Description,Amount\n1,2,3\n');
      expect(result.ok && result.value.preamble.map((record) => record.line)).toEqual([1, 2]);
      expect(result.ok && result.value.header.line).toBe(4);
    });
  });

  describe('semicolonDelimiter', () => {
    it('readsDecimalCommasAsText', () => {
      const result = readCsv('Date;Description;Amount\n2026-01-02;Coffee;4,50\n');
      expect(result.ok && result.value.delimiter).toBe(';');
      expect(result.ok && result.value.rows[0]?.fields[2]).toBe('4,50');
    });
  });

  describe('tabDelimiter', () => {
    it('detectsTab', () => {
      expect(detectDelimiter('A\tB\tC\n1\t2\t3\n')).toBe('\t');
    });
  });

  describe('rowWithWrongColumnCount', () => {
    it('returnsWrongColumnCountWithTheLine', () => {
      expect(readCsv('A,B,C\n1,2,3\n4,5\n6,7,8\n')).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.wrongColumnCount, row: 3 },
      });
    });
  });

  describe('unclosedQuote', () => {
    it('returnsUnclosedQuoteWithTheStartLine', () => {
      expect(readCsv('A,B\n1,2\n"open,3\n')).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.unclosedQuote, row: 3 },
      });
    });
  });

  describe('headerOnly', () => {
    it('returnsNoRows', () => {
      expect(readCsv('A,B,C\n')).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.noRows },
      });
    });
  });

  describe('singleColumn', () => {
    it('returnsNoHeader', () => {
      expect(readCsv('just text\nmore text\n')).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.noHeader },
      });
    });
  });

  describe('emptyInput', () => {
    it('returnsNoHeader', () => {
      expect(readCsv('')).toEqual({ ok: false, error: { code: IMPORT_FAILURE_CODE.noHeader } });
    });
  });

  describe('tooManyRecords', () => {
    it('returnsTooManyRows', () => {
      const text = `A,B\n${'1,2\n'.repeat(MAX_CSV_ROWS + 1)}`;
      expect(readCsv(text)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.tooManyRows },
      });
    });
  });

  describe('longPreambleAndFullRows', () => {
    it('returnsTooManyRows', () => {
      const text = `${'x\n'.repeat(MAX_LEADING_RECORDS)}A,B\n${'1,2\n'.repeat(MAX_CSV_ROWS)}`;
      expect(readCsv(text)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.tooManyRows },
      });
    });
  });

  describe('recordsAtTheLimit', () => {
    it('readsTheFile', () => {
      const text = `A,B\n${'1,2\n'.repeat(MAX_CSV_ROWS)}`;
      expect(readCsv(text).ok).toBe(true);
    });
  });

  describe('anyText', () => {
    it('neverThrows', () => {
      fc.assert(
        fc.property(
          fc.string({ unit: fc.constantFrom('a', ',', ';', '\t', '"', '\n', '\r') }),
          (text) => {
            expect(() => readCsv(text)).not.toThrow();
          },
        ),
      );
    });
  });

  describe('anyQuotedTable', () => {
    it('readsBackTheCells', () => {
      const cell = fc.string({ unit: fc.constantFrom('x', ',', '"', '\n', ' ') });
      fc.assert(
        fc.property(fc.array(fc.tuple(cell, cell), { minLength: 1, maxLength: 5 }), (cells) => {
          const quote = (value: string): string => `"${value.split('"').join('""')}"`;
          const lines = cells.map(([left, right]) => `${quote(left)},${quote(right)}`);
          const result = readCsv(`A,B\n${lines.join('\n')}`);
          expect(result.ok && result.value.rows.map((row) => row.fields)).toEqual(cells);
        }),
      );
    });
  });
});
