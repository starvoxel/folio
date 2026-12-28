// ------------------------------
// import-failures.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The import area's codes for why a file cannot be imported, and every sentence import shows
 * (I1.16). A failure names a row or column at most, never a cell's content.
 */

import type { SuspiciousCode } from './suspicious-checks.js';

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
  unknownLayout: 'unknownLayout',
  severalLayouts: 'severalLayouts',
  textAboveRows: 'textAboveRows',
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
  unknownLayout: 'Folio does not recognise the columns in this file.',
  severalLayouts:
    'More than one bank file format fits this file. Delete or change one of them in Settings, then import again.',
  textAboveRows:
    'The file has other lines above its transactions and no line with the column names. Correct any of those lines that is a transaction, delete the others, then import the file again.',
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

/** Why staging refused a file. Nothing is added either way. */
export const STAGING_FAILURE = { providerMismatch: 'providerMismatch' } as const;

/** One of the values of `STAGING_FAILURE`. */
export type StagingFailure = (typeof STAGING_FAILURE)[keyof typeof STAGING_FAILURE];

/** The sentence shown for each staging failure. */
export const STAGING_FAILURE_MESSAGES: Readonly<Record<StagingFailure, string>> = {
  providerMismatch: "The file is from a different provider than the account's.",
};

/** The sentence shown for each suspicious flag. */
export const SUSPICIOUS_MESSAGES: Readonly<Record<SuspiciousCode, string>> = {
  newMerchantLarge: 'A large charge from a merchant this account has not paid before.',
  repeatedCharges: 'Several charges from the same merchant within a few days.',
  aboveMerchantNorm: 'Far more than this merchant usually charges.',
  foreignCurrency: 'A charge in a foreign currency.',
};
