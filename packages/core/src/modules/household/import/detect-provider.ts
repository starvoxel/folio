// ------------------------------
// detect-provider.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Picks the provider profile that fits a CSV's header (AD-8, stage 2). Scored rather than exact,
 * so extra columns do not stop a match. A near tie goes to the household's own profile, or asks the
 * person to map columns.
 */

import type { CsvRecord, CsvTable } from './csv-reader.js';
import { parseDateColumns } from './date-parsing.js';
import { findColumn, foldHeader } from './header-matching.js';
import { profileTable } from './profile-table.js';
import {
  LAYOUT_KIND,
  dateColumnNames,
  isOwnProfile,
  type ProviderProfile,
} from './provider-profile.js';

/** The outcomes of detection. */
export const DETECTION_KIND = { matched: 'matched', needsMapping: 'needsMapping' } as const;

/** How far the best score must beat every other before it is chosen alone. */
export const DETECTION_MARGIN = 1;

/** How many data rows are tried in the profile's date format while scoring. */
export const DATE_SAMPLE_ROWS = 5;

/**
 * The result of detection. `alternatives` are the built-in profiles that fit as well as the chosen
 * one; `candidates` are the profiles that fit, best first, when none won.
 */
export type Detection =
  | {
      readonly kind: typeof DETECTION_KIND.matched;
      readonly profile: ProviderProfile;
      readonly alternatives: readonly ProviderProfile[];
    }
  | {
      readonly kind: typeof DETECTION_KIND.needsMapping;
      readonly candidates: readonly ProviderProfile[];
    };

/**
 * Score how well a profile fits a file. A header layout scores one point per header, and one each
 * for their order, the first dates reading and the marker. A file with no header row must have the
 * layout's column count and readable dates, and scores one point per column plus one.
 * @param table - The file.
 * @param profile - The profile.
 * @returns The score, or null when the profile does not fit.
 */
export function scoreProfile(table: CsvTable, profile: ProviderProfile): number | null {
  const { layout } = profile;
  if (layout.kind === LAYOUT_KIND.noHeader) {
    const fits =
      table.preamble.length === 0 &&
      table.header.fields.length === layout.columns.length &&
      datesFit(table, profile);
    return fits ? layout.columns.length + 1 : null;
  }
  const positions = layout.headers.map((name) => findColumn(table.header.fields, name));
  if (positions.includes(undefined)) {
    return null;
  }
  const isInOrder = positions.every(
    (position, index) => index === 0 || (position ?? 0) > (positions[index - 1] ?? 0),
  );
  const score = layout.headers.length + (isInOrder ? 1 : 0) + (datesFit(table, profile) ? 1 : 0);
  if (layout.firstLineMarker === undefined) {
    return score;
  }
  const marker = foldHeader(layout.firstLineMarker);
  const hasMarker = table.preamble.some((record) => foldHeader(record.raw).includes(marker));
  return hasMarker ? score + 1 : null;
}

/**
 * Tell whether the first data rows with a date read the way the profile says.
 * @param table - The file.
 * @param profile - The profile, whose date columns the file has.
 * @returns True when at least one row was tried and every one read.
 */
function datesFit(table: CsvTable, profile: ProviderProfile): boolean {
  const { header, rows } = profileTable(table, profile);
  const names = dateColumnNames(profile.columns.date);
  const cellOf =
    (row: CsvRecord) =>
    (name: string): string =>
      row.fields[findColumn(header, name) ?? -1] ?? '';
  // Rows with no date at all, such as some pending rows, say nothing about the format.
  const sample: CsvRecord[] = [];
  for (const row of rows) {
    if (sample.length === DATE_SAMPLE_ROWS) {
      break;
    }
    if (names.some((name) => cellOf(row)(name).trim() !== '')) {
      sample.push(row);
    }
  }
  return (
    sample.length > 0 &&
    sample.every((row) => parseDateColumns(profile.columns.date, cellOf(row)) !== null)
  );
}

/**
 * Choose the profile for a file. The best fit wins when no other is within the margin; of several
 * that close, the household's own wins, since an edited copy is there to replace what it copied.
 * @param table - The file.
 * @param profiles - The bundled and saved profiles.
 * @returns The chosen profile, or the fitting candidates when the person must map columns.
 */
export function detectProvider(table: CsvTable, profiles: readonly ProviderProfile[]): Detection {
  const fitting = profiles
    .map((profile) => ({ profile, score: scoreProfile(table, profile) }))
    .filter((entry): entry is { profile: ProviderProfile; score: number } => entry.score !== null)
    .sort((left, right) => right.score - left.score);
  const best = fitting[0]?.score ?? 0;
  const close = fitting
    .filter(({ score }) => best - score < DETECTION_MARGIN)
    .map(({ profile }) => profile);
  const own = close.filter(isOwnProfile);
  const [chosen, tied] = own.length > 0 ? own : close;
  if (chosen !== undefined && tied === undefined) {
    return {
      kind: DETECTION_KIND.matched,
      profile: chosen,
      alternatives: close.filter((profile) => profile !== chosen),
    };
  }
  return { kind: DETECTION_KIND.needsMapping, candidates: fitting.map((entry) => entry.profile) };
}
