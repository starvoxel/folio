// ------------------------------
// import-file.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import malformedCsv from '#tests/fixtures/csv/malformed-date.csv?raw';
import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import unmatchedCsv from '#tests/fixtures/csv/unmatched-layout.csv?raw';
import {
  DEBIT_CREDIT_CSV,
  SIGNED_CSV,
  SIGNED_PROFILE,
} from '#tests/support/csv-import-profiles.js';
import { unwrapResult } from '../../../support/result.js';
import { BUNDLED_PROFILES } from './bundled-profiles.js';
import { readImportFile, readTableToMatch, readWithProfile } from './import-file.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import {
  AMOUNT_KIND,
  DATE_FORMAT,
  LAYOUT_KIND,
  MONEY_OUT_SIGN,
  ownProfile,
} from './provider-profile.js';

/**
 * @param text - Plain ASCII text, as every fixture here is.
 * @returns Its bytes.
 */
function bytesOf(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

/**
 * @param text - The file's text.
 * @returns Why it was refused, or null when it was read.
 */
function failureOf(text: string): unknown {
  const read = readImportFile(bytesOf(text), BUNDLED_PROFILES);
  return read.ok ? null : read.error.code;
}

describe('readImportFile', () => {
  describe('aFileThatTwoProfilesFitEqually', () => {
    it('saysSoRatherThanThatNoneDoes', () => {
      const twins = [SIGNED_PROFILE, { ...SIGNED_PROFILE, id: 'invented-twin' }];
      const read = readImportFile(bytesOf(SIGNED_CSV), twins);
      expect(!read.ok && read.error.code).toBe(IMPORT_FAILURE_CODE.severalLayouts);
    });
  });

  describe('aBundledProvidersFile', () => {
    it('readsItsRowsWithThatProfile', () => {
      const read = readImportFile(bytesOf(eqBankCsv), BUNDLED_PROFILES);
      expect(read.ok && read.value.profile.id).toBe('eq-bank');
      expect(read.ok && read.value.rows).toHaveLength(eqBankCsv.trim().split('\n').length - 1);
    });
  });

  describe('aFileThatCannotBeRead', () => {
    it.each([
      ['unmatchedLayout', unmatchedCsv, IMPORT_FAILURE_CODE.unknownLayout],
      ['malformedDate', malformedCsv, IMPORT_FAILURE_CODE.badDate],
      ['binaryContent', '\0', IMPORT_FAILURE_CODE.notText],
      ['openQuote', '"Posting', IMPORT_FAILURE_CODE.unclosedQuote],
    ])('returnsItsCode', (_name, text, code) => {
      expect(failureOf(text)).toBe(code);
    });
  });
});

describe('readWithProfile', () => {
  const table = unwrapResult(readTableToMatch(bytesOf(unmatchedCsv)));
  const mapped = ownProfile('own-1', {
    name: 'My credit union',
    layout: { kind: LAYOUT_KIND.header, headers: ['Posting', 'Details', 'Value'] },
    columns: {
      date: { column: 'Posting', format: DATE_FORMAT.isoDate },
      description: ['Details'],
      amount: { kind: AMOUNT_KIND.signed, column: 'Value', moneyOut: MONEY_OUT_SIGN.negative },
    },
  });

  describe('aProfileMadeForTheFile', () => {
    it('readsItNowAndRecognisesItNextTime', () => {
      const read = unwrapResult(readWithProfile(table, mapped));
      const later = readImportFile(bytesOf(unmatchedCsv), [...BUNDLED_PROFILES, mapped]);
      expect(read.rows).toHaveLength(2);
      expect(later).toEqual({ ok: true, value: read });
    });
  });

  describe('aProfileWithTheWrongDateFormat', () => {
    it('namesTheRowAndColumn', () => {
      const date = { column: 'Posting', format: DATE_FORMAT.slashDayFirst };
      const wrong = { ...mapped, columns: { ...mapped.columns, date } };
      expect(readWithProfile(table, wrong)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.badDate, row: 2, column: 'Posting' },
      });
    });
  });
});

describe('readTableToMatch', () => {
  describe('otherLinesAboveUnnamedColumns', () => {
    it.each([
      ['aTitle', 'Account 1234\n2026-01-02,Cafe,-1.00\n2026-01-03,Shop,2.00\n'],
      ['aShorterRow', '2026-01-02,Cafe\n2026-01-02,Cafe,-1.00\n2026-01-03,Shop,2.00\n'],
    ])('isRefusedSoThatNoRowGoesMissing', (_name, text) => {
      expect(readTableToMatch(bytesOf(text))).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.textAboveRows },
      });
    });
  });

  describe('otherLinesAboveNamedColumns', () => {
    it('isRead', () => {
      expect(readTableToMatch(bytesOf(DEBIT_CREDIT_CSV)).ok).toBe(true);
    });
  });
});
