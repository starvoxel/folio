// ------------------------------
// detect-provider.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Picks the provider profile that fits a CSV's header (AD-8, stage 2). Scored rather than exact,
 * so extra columns do not stop a match, and a near tie asks the person to map columns instead.
 */

import type { CsvTable } from './csv-reader.js';
import { parseDateCell } from './date-parsing.js';
import { findColumn, foldHeader } from './header-matching.js';
import type { ProviderProfile } from './provider-profile.js';

/** The outcomes of detection. */
export const DETECTION_KIND = { matched: 'matched', needsMapping: 'needsMapping' } as const;

/** How far the best score must beat the next before the best is chosen. */
export const DETECTION_MARGIN = 1;

/** How many data rows are tried in the profile's date format while scoring. */
export const DATE_SAMPLE_ROWS = 5;

/** The result of detection. `candidates` are the profiles that fit, best first, when none won. */
export type Detection =
  | { readonly kind: typeof DETECTION_KIND.matched; readonly profile: ProviderProfile }
  | {
      readonly kind: typeof DETECTION_KIND.needsMapping;
      readonly candidates: readonly ProviderProfile[];
    };

/**
 * Score how well a profile fits a file: one point per detection header, and one each for the
 * headers being in the profile's order, the first rows' dates reading in its format, and the marker.
 * @param table - The file.
 * @param profile - The profile.
 * @returns The score, or null when a detection header or the marker is missing.
 */
export function scoreProfile(table: CsvTable, profile: ProviderProfile): number | null {
  const { headers, firstLineMarker } = profile.detect;
  const positions = headers.map((name) => findColumn(table.header.fields, name));
  if (positions.includes(undefined)) {
    return null;
  }
  const isInOrder = positions.every(
    (position, index) => index === 0 || (position ?? 0) > (positions[index - 1] ?? 0),
  );
  const score = headers.length + (isInOrder ? 1 : 0) + (datesFit(table, profile) ? 1 : 0);
  if (firstLineMarker === undefined) {
    return score;
  }
  const marker = foldHeader(firstLineMarker);
  const hasMarker = table.preamble.some((record) => foldHeader(record.raw).includes(marker));
  return hasMarker ? score + 1 : null;
}

/**
 * Tell whether the first data rows' dates read in the profile's format. Empty cells are skipped.
 * @param table - The file.
 * @param profile - The profile, whose date column is in the header.
 * @returns True when at least one date was tried and every one read.
 */
function datesFit(table: CsvTable, profile: ProviderProfile): boolean {
  const column = findColumn(table.header.fields, profile.columns.date);
  const cells = table.rows
    .slice(0, DATE_SAMPLE_ROWS)
    .map((row) => (column === undefined ? '' : (row.fields[column] ?? '').trim()))
    .filter((cell) => cell !== '');
  return (
    cells.length > 0 && cells.every((cell) => parseDateCell(cell, profile.dateFormat) !== null)
  );
}

/**
 * Choose the profile for a file. The best fit wins only when it beats the next by the margin.
 * @param table - The file.
 * @param profiles - The bundled and saved profiles.
 * @returns The chosen profile, or the fitting candidates when the person must map columns.
 */
export function detectProvider(table: CsvTable, profiles: readonly ProviderProfile[]): Detection {
  const fitting = profiles
    .map((profile) => ({ profile, score: scoreProfile(table, profile) }))
    .filter((entry): entry is { profile: ProviderProfile; score: number } => entry.score !== null)
    .sort((left, right) => right.score - left.score);
  const [best, next] = fitting;
  if (best !== undefined && (next === undefined || best.score - next.score >= DETECTION_MARGIN)) {
    return { kind: DETECTION_KIND.matched, profile: best.profile };
  }
  return { kind: DETECTION_KIND.needsMapping, candidates: fitting.map((entry) => entry.profile) };
}
