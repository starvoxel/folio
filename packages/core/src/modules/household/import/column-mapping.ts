// ------------------------------
// column-mapping.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Lists the columns of a file no profile recognises, with samples of what they hold, so a person can
 * say what each one is (I1.4). Their answers become a provider profile.
 */

import { parseAmountCell } from './amount-parsing.js';
import type { CsvTable } from './csv-reader.js';
import { parseDateCell } from './date-parsing.js';
import { collapseSpaces, sameColumn } from './header-matching.js';
import { DATE_FORMAT } from './provider-profile.js';

/** How many rows of the file show what a column holds. */
export const SAMPLE_ROWS = 3;

/** A column a person can choose. */
export interface FileColumn {
  readonly name: string;
  /** Its cells in the first rows. */
  readonly samples: readonly string[];
}

/**
 * Tell whether a file seems to name its columns. A first line that holds a date or an amount is a
 * transaction; a file with other text above its columns is taken to name them.
 * @param table - The file.
 * @returns True when its first line reads as column names.
 */
export function seemsToNameColumns(table: CsvTable): boolean {
  return table.preamble.length > 0 || !table.header.fields.some(isValue);
}

/**
 * List the columns a person can choose from. An empty name, or one that repeats, is left out, since
 * a profile finds a column by the first header with its name.
 * @param table - The file.
 * @param hasHeaderRow - Whether its first line names the columns.
 * @param nameOf - Names the column at a position, counted from 1, when the file does not.
 * @returns The columns, in the order of the file.
 */
export function fileColumns(
  table: CsvTable,
  hasHeaderRow: boolean,
  nameOf: (position: number) => string,
): readonly FileColumn[] {
  const names = table.header.fields.map((cell, index) =>
    hasHeaderRow ? collapseSpaces(cell) : nameOf(index + 1),
  );
  const rows = (hasHeaderRow ? table.rows : [table.header, ...table.rows]).slice(0, SAMPLE_ROWS);
  return names.flatMap((name, index) =>
    name === '' || names.findIndex((other) => sameColumn(other, name)) !== index
      ? []
      : [{ name, samples: rows.map((row) => row.fields[index] ?? '') }],
  );
}

/**
 * @param cell - A cell of the first line.
 * @returns True when it reads as a date or an amount.
 */
function isValue(cell: string): boolean {
  const amount = parseAmountCell(cell);
  return (
    (amount.ok && amount.value !== null) ||
    Object.values(DATE_FORMAT).some((format) => parseDateCell(cell, format) !== null)
  );
}
