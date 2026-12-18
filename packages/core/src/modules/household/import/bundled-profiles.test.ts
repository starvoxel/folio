// ------------------------------
// bundled-profiles.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import eqBankCsv from '../../../../../../tests/fixtures/csv/eq-bank.csv?raw';
import malformedDateCsv from '../../../../../../tests/fixtures/csv/malformed-date.csv?raw';
import unmatchedCsv from '../../../../../../tests/fixtures/csv/unmatched-layout.csv?raw';
import { unwrapResult } from '../../../support/result.js';
import { BUNDLED_PROFILES, BUNDLED_PROFILE_ID } from './bundled-profiles.js';
import { readCsv } from './csv-reader.js';
import { DETECTION_KIND, detectProvider } from './detect-provider.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { STATEMENT_ROW_KIND, readStatement } from './read-statement.js';

/**
 * Detect a fixture against the bundled profiles.
 * @param text - The fixture's text.
 * @returns The id of the matched profile, or null when the file needs a mapping.
 */
function detectedId(text: string): string | null {
  const detection = detectProvider(unwrapResult(readCsv(text)), BUNDLED_PROFILES);
  return detection.kind === DETECTION_KIND.matched ? detection.profile.id : null;
}

describe('BUNDLED_PROFILES', () => {
  describe('defaultState', () => {
    it('hasOneProfilePerId', () => {
      expect(BUNDLED_PROFILES.map((profile) => profile.id)).toEqual(
        Object.values(BUNDLED_PROFILE_ID),
      );
    });
  });

  describe('eqBankFixture', () => {
    it('detectsAsEqBank', () => {
      expect(detectedId(eqBankCsv)).toBe(BUNDLED_PROFILE_ID.eqBank);
    });

    it('readsEveryRowAsPostedWithABalance', () => {
      const profile = BUNDLED_PROFILES.find((entry) => entry.id === BUNDLED_PROFILE_ID.eqBank);
      const table = unwrapResult(readCsv(eqBankCsv));
      const rows = profile === undefined ? [] : unwrapResult(readStatement(table, profile));
      expect(
        rows.filter((row) => row.kind === STATEMENT_ROW_KIND.posted && row.balance !== null),
      ).toHaveLength(table.rows.length);
    });
  });

  describe('unmatchedFixture', () => {
    it('asksForAMapping', () => {
      expect(detectedId(unmatchedCsv)).toBeNull();
    });
  });

  describe('malformedFixture', () => {
    it('failsNamingTheRowAndColumn', () => {
      const table = unwrapResult(readCsv(malformedDateCsv));
      const profile = BUNDLED_PROFILES.find((entry) => entry.id === BUNDLED_PROFILE_ID.eqBank);
      expect(profile !== undefined && readStatement(table, profile)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.badDate, row: 4, column: 'Transfer date' },
      });
    });
  });
});
