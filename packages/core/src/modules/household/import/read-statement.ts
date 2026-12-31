// ------------------------------
// read-statement.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Reads a CSV's data rows with a provider profile (AD-8, stage 3): dates, descriptions, amounts
 * with money in positive, balances, and which rows are pending.
 */

import type { LocalDate } from '../../../domain/local-date.js';
import type { Money } from '../../../domain/money.js';
import { err, ok, type Result } from '../../../support/result.js';
import {
  applyMoneyOutSign,
  debitCreditAmount,
  parseAmountCell,
  type AmountCellFailure,
} from './amount-parsing.js';
import type { CsvRecord, CsvTable } from './csv-reader.js';
import { parseDateColumns } from './date-parsing.js';
import { findColumn, foldHeader } from './header-matching.js';
import { IMPORT_FAILURE_CODE, importFailure, type ImportFailure } from './import-failures.js';
import { profileTable } from './profile-table.js';
import {
  AMOUNT_KIND,
  dateColumnNames,
  profileColumns,
  type ProviderProfile,
} from './provider-profile.js';

/** Whether a row is a posted transaction, a pending one, or a pending one that says too little. */
export const STATEMENT_ROW_KIND = {
  posted: 'posted',
  pending: 'pending',
  unread: 'unread',
} as const;

/** A row that is a transaction, read. `raw` and `line` are kept for the source fingerprint (AD-8). */
export interface TransactionRow {
  readonly kind: typeof STATEMENT_ROW_KIND.posted | typeof STATEMENT_ROW_KIND.pending;
  readonly line: number;
  readonly raw: string;
  readonly date: LocalDate;
  readonly description: string;
  /** Money in is positive. */
  readonly amount: Money;
  /** Null for a pending row: the bank's balance leaves it out. */
  readonly balance: Money | null;
  readonly currency: string | null;
  /** The bank's own category for the merchant, as written in the file. */
  readonly merchantCategory: string | null;
}

/** A pending row whose date or amount cannot be read, which banks often leave out until it posts. */
export interface UnreadRow {
  readonly kind: typeof STATEMENT_ROW_KIND.unread;
  readonly line: number;
}

/** One data row of a statement. */
export type StatementRow = TransactionRow | UnreadRow;

/**
 * @param row - A row of a statement.
 * @returns True when it is a transaction, posted or pending.
 */
export function isTransactionRow(row: StatementRow): row is TransactionRow {
  return row.kind !== STATEMENT_ROW_KIND.unread;
}

/**
 * Read every data row with a profile. A posted row that cannot be read fails the whole file.
 * @param table - The file.
 * @param profile - The detected or chosen profile.
 * @returns The rows in file order, or the first failure, naming its row and column.
 */
export function readStatement(
  table: CsvTable,
  profile: ProviderProfile,
): Result<readonly StatementRow[], ImportFailure> {
  const { header, rows: records } = profileTable(table, profile);
  const missing = profileColumns(profile).find((name) => findColumn(header, name) === undefined);
  if (missing !== undefined) {
    return err(importFailure(IMPORT_FAILURE_CODE.columnMissing, table.header.line, missing));
  }
  const rows: StatementRow[] = [];
  for (const record of records) {
    const cell = (name: string): string => record.fields[findColumn(header, name) ?? -1] ?? '';
    const isPending = isPendingRow(cell, profile);
    const row = readRow(record, cell, profile, isPending);
    if (row.ok) {
      rows.push(row.value);
    } else if (isPending) {
      rows.push({ kind: STATEMENT_ROW_KIND.unread, line: record.line });
    } else {
      return row;
    }
  }
  return ok(rows);
}

/**
 * @param cell - Reads a cell of the row by column name.
 * @param profile - The profile.
 * @param profile.pending - How it marks a pending row, if it does.
 * @returns True when the profile's pending column says the row is pending.
 */
function isPendingRow(cell: (name: string) => string, { pending }: ProviderProfile): boolean {
  if (pending === undefined) {
    return false;
  }
  const status = foldHeader(cell(pending.column));
  return pending.values.some((value) => foldHeader(value) === status);
}

/**
 * Read one data row.
 * @param record - The row.
 * @param cell - Reads a cell of the row by column name.
 * @param profile - The profile.
 * @param isPending - Whether the row is pending, so its balance is not read.
 * @returns The row, or why it could not be read.
 */
function readRow(
  record: CsvRecord,
  cell: (name: string) => string,
  profile: ProviderProfile,
  isPending: boolean,
): Result<TransactionRow, ImportFailure> {
  const { columns } = profile;
  const { line, raw } = record;
  const date = parseDateColumns(columns.date, cell);
  if (date === null) {
    const [dateColumn = ''] = dateColumnNames(columns.date);
    return err(importFailure(IMPORT_FAILURE_CODE.badDate, line, dateColumn));
  }
  const amount = readAmount(record, cell, profile);
  if (!amount.ok) {
    return amount;
  }
  const balance =
    isPending || columns.balance === undefined ? ok(null) : parseAmountCell(cell(columns.balance));
  if (!balance.ok) {
    return err(importFailure(balance.error, line, columns.balance));
  }
  const description = columns.description
    .map((name) => cell(name).trim())
    .filter((text) => text !== '')
    .join(' ');
  const optionalText = (name: string | undefined): string | null =>
    (name === undefined ? '' : cell(name).trim()) || null;
  return ok({
    kind: isPending ? STATEMENT_ROW_KIND.pending : STATEMENT_ROW_KIND.posted,
    line,
    raw,
    date,
    description,
    amount: amount.value,
    balance: balance.value,
    currency: optionalText(columns.currency),
    merchantCategory: optionalText(columns.merchantCategory),
  });
}

/**
 * Read a row's amount with the profile's sign direction.
 * @param record - The row.
 * @param cell - Reads a cell of the row by column name.
 * @param profile - The profile.
 * @returns The amount with money in positive, or why it could not be read.
 */
function readAmount(
  record: CsvRecord,
  cell: (name: string) => string,
  profile: ProviderProfile,
): Result<Money, ImportFailure> {
  const { amount } = profile.columns;
  const fail = (
    code: AmountCellFailure | typeof IMPORT_FAILURE_CODE.noAmount,
    column: string,
  ): Result<never, ImportFailure> => err(importFailure(code, record.line, column));
  if (amount.kind === AMOUNT_KIND.signed) {
    const value = parseAmountCell(cell(amount.column));
    if (!value.ok) {
      return fail(value.error, amount.column);
    }
    return value.value === null
      ? fail(IMPORT_FAILURE_CODE.badAmount, amount.column)
      : ok(applyMoneyOutSign(value.value, amount.moneyOut));
  }
  const debit = parseAmountCell(cell(amount.debit));
  if (!debit.ok) {
    return fail(debit.error, amount.debit);
  }
  const credit = parseAmountCell(cell(amount.credit));
  if (!credit.ok) {
    return fail(credit.error, amount.credit);
  }
  const combined = debitCreditAmount(debit.value, credit.value);
  return combined === null ? fail(IMPORT_FAILURE_CODE.noAmount, amount.debit) : ok(combined);
}
