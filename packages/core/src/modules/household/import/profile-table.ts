// ------------------------------
// profile-table.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The header and data rows of a file as one profile sees them. A profile for a file with no header
 * row supplies the column names, and the record taken as the header is really the first row.
 */

import type { CsvRecord, CsvTable } from './csv-reader.js';
import { LAYOUT_KIND, type ProviderProfile } from './provider-profile.js';

/** The column names and data rows a profile reads. */
export interface ProfileTable {
  readonly header: readonly string[];
  readonly rows: readonly CsvRecord[];
}

/**
 * See a file through a profile's layout.
 * @param table - The file.
 * @param profile - The profile.
 * @returns The column names and the data rows.
 */
export function profileTable(table: CsvTable, profile: ProviderProfile): ProfileTable {
  const { layout } = profile;
  return layout.kind === LAYOUT_KIND.header
    ? { header: table.header.fields, rows: table.rows }
    : { header: layout.columns, rows: [table.header, ...table.rows] };
}
