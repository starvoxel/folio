// ------------------------------
// bundled-profiles.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import ctfsCsv from '../../../../../../tests/fixtures/csv/ctfs.csv?raw';
import eqBankCsv from '../../../../../../tests/fixtures/csv/eq-bank.csv?raw';
import malformedDateCsv from '../../../../../../tests/fixtures/csv/malformed-date.csv?raw';
import rbcCsv from '../../../../../../tests/fixtures/csv/rbc.csv?raw';
import tdCsv from '../../../../../../tests/fixtures/csv/td.csv?raw';
import unmatchedCsv from '../../../../../../tests/fixtures/csv/unmatched-layout.csv?raw';
import { unwrapResult } from '../../../support/result.js';
import { BUNDLED_PROFILES, BUNDLED_PROFILE_ID } from './bundled-profiles.js';
import { readCsv } from './csv-reader.js';
import { DETECTION_KIND, detectProvider } from './detect-provider.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { STATEMENT_ROW_KIND, readStatement, type StatementRow } from './read-statement.js';

/** Each provider fixture: the profile it must detect as, its text and its number of data rows. */
const PROVIDER_FIXTURES: readonly (readonly [string, string, number])[] = [
  [BUNDLED_PROFILE_ID.ctfs, ctfsCsv, 10],
  [BUNDLED_PROFILE_ID.eqBank, eqBankCsv, 14],
  [BUNDLED_PROFILE_ID.rbc, rbcCsv, 12],
  [BUNDLED_PROFILE_ID.td, tdCsv, 12],
];

/**
 * Detect a fixture against the bundled profiles.
 * @param text - The fixture's text.
 * @returns The id of the matched profile, or null when the file needs a mapping.
 */
function detectedId(text: string): string | null {
  const detection = detectProvider(unwrapResult(readCsv(text)), BUNDLED_PROFILES);
  return detection.kind === DETECTION_KIND.matched ? detection.profile.id : null;
}

/**
 * Read a fixture with the bundled profile it detects as.
 * @param text - The fixture's text.
 * @returns The rows, or what `readStatement` failed with.
 */
function readFixture(text: string): ReturnType<typeof readStatement> {
  const table = unwrapResult(readCsv(text));
  const detection = detectProvider(table, BUNDLED_PROFILES);
  if (detection.kind !== DETECTION_KIND.matched) {
    throw new Error('The fixture matched no bundled profile');
  }
  return readStatement(table, detection.profile);
}

/**
 * Count the posted rows a fixture reads as.
 * @param text - The fixture's text.
 * @returns The count, or -1 when the file could not be read.
 */
function postedCount(text: string): number {
  const rows = readFixture(text);
  return rows.ok
    ? rows.value.filter((row: StatementRow) => row.kind === STATEMENT_ROW_KIND.posted).length
    : -1;
}

/**
 * Read a fixture and take one posted row.
 * @param text - The fixture's text.
 * @param index - The row's index among the data rows.
 * @returns The row's date and amount, or null when it is missing or pending.
 */
function postedRow(text: string, index: number): readonly [string, number] | null {
  const rows = readFixture(text);
  const row = rows.ok ? rows.value[index] : undefined;
  return row?.kind === STATEMENT_ROW_KIND.posted ? [row.date, row.amount] : null;
}

describe('BUNDLED_PROFILES', () => {
  describe('defaultState', () => {
    it('hasOneProfilePerId', () => {
      expect(BUNDLED_PROFILES.map((profile) => profile.id).sort()).toEqual(
        Object.values(BUNDLED_PROFILE_ID).sort(),
      );
    });
  });

  describe('providerFixtures', () => {
    it.each(PROVIDER_FIXTURES)('detectEachAsItsOwnProviderOnly', (id, text) => {
      expect(detectedId(text)).toBe(id);
    });

    it.each(PROVIDER_FIXTURES)('readEveryDataRow', (_id, text, dataRows) => {
      expect(postedCount(text)).toBe(dataRows);
    });
  });

  describe('ctfsFixture', () => {
    it('readsAPurchaseAsMoneyOut', () => {
      expect(postedRow(ctfsCsv, 0)?.[1]).toBeLessThan(0);
    });
  });

  describe('rbcFixture', () => {
    it('readsMonthFirstDatesAndMoneyOutNegative', () => {
      expect(postedRow(rbcCsv, 0)).toEqual(['2026-11-02', -400]);
    });
  });

  describe('tdFixture', () => {
    it('readsTheFirstLineAsARowWithItsDateParts', () => {
      expect(postedRow(tdCsv, 0)).toEqual(['2026-11-03', -4599]);
    });

    it('readsACreditAsMoneyIn', () => {
      expect(postedRow(tdCsv, 2)).toEqual(['2026-11-10', 150000]);
    });
  });

  describe('unmatchedFixture', () => {
    it('asksForAMapping', () => {
      expect(detectedId(unmatchedCsv)).toBeNull();
    });
  });

  describe('malformedFixture', () => {
    it('failsNamingTheRowAndColumn', () => {
      expect(readFixture(malformedDateCsv)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.badDate, row: 4, column: 'Transfer date' },
      });
    });
  });
});
