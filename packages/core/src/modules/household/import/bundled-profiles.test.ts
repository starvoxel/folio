// ------------------------------
// bundled-profiles.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import malformedDateCsv from '#tests/fixtures/csv/malformed-date.csv?raw';
import unmatchedCsv from '#tests/fixtures/csv/unmatched-layout.csv?raw';
import { OWN_PROFILE } from '#tests/support/csv-import-profiles.js';
import { unwrapResult } from '../../../support/result.js';
import { BUNDLED_PROFILES, profilesOf } from './bundled-profiles.js';
import { readCsv } from './csv-reader.js';
import { DETECTION_KIND, detectProvider } from './detect-provider.js';
import { foldHeader } from './header-matching.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { LAYOUT_KIND, isOwnProfile, type ProviderProfile } from './provider-profile.js';
import { STATEMENT_ROW_KIND, readStatement } from './read-statement.js';

const PROFILE_FILES = import.meta.glob<ProviderProfile>('./profiles/*.json', {
  eager: true,
  import: 'default',
});

// One invented fixture per bundled profile, named after the profile's id.
const PROVIDER_CSV = import.meta.glob<string>('#tests/fixtures/csv/providers/*.csv', {
  eager: true,
  import: 'default',
  query: '?raw',
});
const FIXTURES: readonly (readonly [string, string])[] = Object.entries(PROVIDER_CSV).map(
  ([path, text]) => [path.slice(path.lastIndexOf('/') + 1, -'.csv'.length), text],
);
const fixture = (id: string): string => FIXTURES.find(([fixtureId]) => fixtureId === id)?.[1] ?? '';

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
 * Tell whether a fixture's posted rows are exactly its lines after the header, or all its lines
 * for a profile with no header, so no data row was dropped at either end.
 * @param text - The fixture's text.
 * @returns True when the rows read, all posted, start right after the header and run to the end.
 */
function readsEveryDataLine(text: string): boolean {
  const table = unwrapResult(readCsv(text));
  const detection = detectProvider(table, BUNDLED_PROFILES);
  const rows = readFixture(text);
  const lines = text.split('\r\n').join('\n').trimEnd().split('\n');
  const raws = rows.ok
    ? rows.value.filter((row) => row.kind === STATEMENT_ROW_KIND.posted).map((row) => row.raw)
    : [];
  const before = lines[lines.length - raws.length - 1];
  const { layout } =
    detection.kind === DETECTION_KIND.matched ? detection.profile : { layout: null };
  const startsRight =
    layout?.kind === LAYOUT_KIND.header
      ? before !== undefined &&
        layout.headers.every((name) => foldHeader(before).includes(foldHeader(name)))
      : raws.length === lines.length;
  return raws.length > 0 && startsRight && raws.join('\n') === lines.slice(-raws.length).join('\n');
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

describe('profilesOf', () => {
  describe('aHouseholdWithItsOwnProfile', () => {
    it('listsItAfterTheBuiltInOnesWhichAreNeverItsOwn', () => {
      expect(profilesOf({ providerProfiles: [OWN_PROFILE] })).toEqual([
        ...BUNDLED_PROFILES,
        OWN_PROFILE,
      ]);
      expect(BUNDLED_PROFILES.some(isOwnProfile)).toBe(false);
    });
  });
});

describe('BUNDLED_PROFILES', () => {
  describe('aFileInTheProfilesFolder', () => {
    it('isListed', () => {
      expect(BUNDLED_PROFILES).toEqual(Object.values(PROFILE_FILES));
    });
  });

  describe('defaultState', () => {
    it('hasAFixtureForEveryProfile', () => {
      expect(BUNDLED_PROFILES.map((profile) => profile.id).sort()).toEqual(
        FIXTURES.map(([id]) => id).sort(),
      );
    });
  });

  describe('providerFixtures', () => {
    it.each(FIXTURES)('detectEachAsItsOwnProviderOnly', (id, text) => {
      expect(detectedId(text)).toBe(id);
    });

    it.each(FIXTURES)('readEveryDataRow', (_id, text) => {
      expect(readsEveryDataLine(text)).toBe(true);
    });
  });

  describe('ctfsFixture', () => {
    it('readsAPurchaseAsMoneyOut', () => {
      expect(postedRow(fixture('ctfs'), 0)?.[1]).toBeLessThan(0);
    });
  });

  describe('rbcFixture', () => {
    it('readsMonthFirstDatesAndMoneyOutNegative', () => {
      expect(postedRow(fixture('rbc'), 0)).toEqual(['2026-11-02', -400]);
    });
  });

  describe('tdFixture', () => {
    it('readsTheFirstLineAsARowWithItsDateParts', () => {
      expect(postedRow(fixture('td'), 0)).toEqual(['2026-11-03', -4599]);
    });

    it('readsACreditAsMoneyIn', () => {
      expect(postedRow(fixture('td'), 2)).toEqual(['2026-11-10', 150000]);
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
