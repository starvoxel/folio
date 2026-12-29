// ------------------------------
// import-file.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Reads a chosen CSV from its bytes to its rows (AD-8, stages 1 to 3): decode, split into records,
 * detect the provider, read each row. It needs no account yet.
 */

import { err, ok, type Result } from '../../../support/result.js';
import { seemsToNameColumns } from './column-mapping.js';
import { readCsv, type CsvTable } from './csv-reader.js';
import { DETECTION_KIND, detectProvider } from './detect-provider.js';
import { IMPORT_FAILURE_CODE, importFailure, type ImportFailure } from './import-failures.js';
import type { ProviderProfile } from './provider-profile.js';
import { readStatement, type StatementRow } from './read-statement.js';
import { decodeCsvBytes } from './text-decoding.js';

/** A file that was read, with the profile that recognised it. */
export interface ImportFile {
  readonly profile: ProviderProfile;
  /** Other profiles that fit the file, whose accounts it may go into; see `Detection`. */
  readonly alternatives: readonly ProviderProfile[];
  readonly rows: readonly StatementRow[];
}

/**
 * Read a CSV with whichever profile recognises it.
 * @param bytes - The file's bytes.
 * @param profiles - The profiles to try.
 * @returns The profile and the rows, or why nothing can be imported from the file.
 */
export function readImportFile(
  bytes: Uint8Array,
  profiles: readonly ProviderProfile[],
): Result<ImportFile, ImportFailure> {
  const table = readImportTable(bytes);
  if (!table.ok) {
    return table;
  }
  const detected = detectProvider(table.value, profiles);
  if (detected.kind === DETECTION_KIND.needsMapping) {
    const { unknownLayout, severalLayouts } = IMPORT_FAILURE_CODE;
    return err(importFailure(detected.candidates.length > 1 ? severalLayouts : unknownLayout));
  }
  const { profile, alternatives } = detected;
  const rows = readStatement(table.value, profile);
  return rows.ok ? ok({ profile, alternatives, rows: rows.value }) : rows;
}

/**
 * Split a file into its columns and rows, whichever provider it is from.
 * @param bytes - The file's bytes.
 * @returns The file as a table, or why it is not one.
 */
function readImportTable(bytes: Uint8Array): Result<CsvTable, ImportFailure> {
  const text = decodeCsvBytes(bytes);
  return text.ok ? readCsv(text.value) : text;
}

/**
 * Read a file no profile fits, for a person to say what its columns are (I1.4). Without a line of
 * column names, what is above the first full row may be text or a transaction, so it is refused
 * rather than left out.
 * @param bytes - The file's bytes.
 * @returns The file as a table, or why its columns cannot be matched.
 */
export function readTableToMatch(bytes: Uint8Array): Result<CsvTable, ImportFailure> {
  const table = readImportTable(bytes);
  return table.ok && table.value.preamble.length > 0 && !seemsToNameColumns(table.value)
    ? err(importFailure(IMPORT_FAILURE_CODE.textAboveRows))
    : table;
}

/**
 * Read a file with the profile a person just made for it (I1.4).
 * @param table - The file.
 * @param profile - The profile.
 * @returns The rows, or the first one the profile cannot read.
 */
export function readWithProfile(
  table: CsvTable,
  profile: ProviderProfile,
): Result<ImportFile, ImportFailure> {
  const rows = readStatement(table, profile);
  return rows.ok ? ok({ profile, alternatives: [], rows: rows.value }) : rows;
}
