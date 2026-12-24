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
import { SIGNED_CSV, SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { BUNDLED_PROFILES } from './bundled-profiles.js';
import { readImportFile } from './import-file.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';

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
