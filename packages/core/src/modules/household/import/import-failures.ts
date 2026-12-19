// ------------------------------
// import-failures.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Why a CSV cannot be imported, and the sentence shown for each reason (I1.16). A failure names a
 * row or column at most, never a cell's content.
 */

/** Why reading a CSV failed. Any of them fails the whole file, and nothing is added. */
export const IMPORT_FAILURE_CODE = {
  tooLarge: 'tooLarge',
  tooManyRows: 'tooManyRows',
  notText: 'notText',
  unclosedQuote: 'unclosedQuote',
  noHeader: 'noHeader',
  noRows: 'noRows',
  wrongColumnCount: 'wrongColumnCount',
  columnMissing: 'columnMissing',
  badDate: 'badDate',
  badAmount: 'badAmount',
  tooManyDecimals: 'tooManyDecimals',
  noAmount: 'noAmount',
} as const;

/** One of the codes in `IMPORT_FAILURE_CODE`. */
export type ImportFailureCode = (typeof IMPORT_FAILURE_CODE)[keyof typeof IMPORT_FAILURE_CODE];

/**
 * Why a CSV could not be read. `row` is the line in the file, counted from 1; `column` is a header
 * name from the file or the profile, which is structure rather than household data.
 */
export interface ImportFailure {
  readonly code: ImportFailureCode;
  readonly row?: number;
  readonly column?: string;
}

/** The sentence shown for each failure, before the row and column are added. */
export const IMPORT_FAILURE_MESSAGES: Readonly<Record<ImportFailureCode, string>> = {
  tooLarge: 'The file is larger than 20 MB.',
  tooManyRows: 'The file has more than 50,000 rows.',
  notText: 'The file is not a text CSV.',
  unclosedQuote: 'A quoted field is never closed.',
  noHeader: 'The file has no header row.',
  noRows: 'The file has no transactions.',
  wrongColumnCount: 'A row has a different number of columns from the header.',
  columnMissing: 'A column the provider profile needs is missing.',
  badDate: 'A date could not be read.',
  badAmount: 'An amount could not be read.',
  tooManyDecimals: 'An amount has more than two decimals, so it would have to be rounded.',
  noAmount: 'A row has neither a debit nor a credit.',
};

/**
 * Build a failure, leaving out the position fields that are not known.
 * @param code - Why the file failed.
 * @param row - The line in the file, counted from 1, when one row is at fault.
 * @param column - The column at fault, when one is.
 * @returns The failure.
 */
export function importFailure(
  code: ImportFailureCode,
  row?: number,
  column?: string,
): ImportFailure {
  return {
    code,
    ...(row === undefined ? {} : { row }),
    ...(column === undefined ? {} : { column }),
  };
}

/**
 * Write a failure as the sentence shown to the person: the reason, then where it is.
 * @param failure - The failure.
 * @returns Text such as "A date could not be read. Row 4, column Date."
 */
export function describeImportFailure(failure: ImportFailure): string {
  const where = [
    failure.row === undefined ? null : `Row ${String(failure.row)}`,
    failure.column === undefined ? null : `column ${failure.column}`,
  ].filter((part) => part !== null);
  const message = IMPORT_FAILURE_MESSAGES[failure.code];
  return where.length === 0 ? message : `${message} ${where.join(', ')}.`;
}
