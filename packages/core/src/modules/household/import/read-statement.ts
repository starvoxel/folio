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
import type { SourceCell } from '../transaction.js';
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

/** Whether a row is a posted transaction or a pending one, which stage 4 drops. */
export const STATEMENT_ROW_KIND = { posted: 'posted', pending: 'pending' } as const;

/** A posted row, read. `raw` and `line` are kept for the source fingerprint (AD-8). */
export interface PostedRow {
  readonly kind: typeof STATEMENT_ROW_KIND.posted;
  readonly line: number;
  readonly raw: string;
  readonly date: LocalDate;
  readonly description: string;
  /** Money in is positive. */
  readonly amount: Money;
  readonly balance: Money | null;
  readonly currency: string | null;
  /** The columns the profile does not read, for rules (C1.4). */
  readonly cells: readonly SourceCell[];
}

/** A pending row. Its other cells are not read, since it never becomes a transaction. */
export interface PendingRow {
  readonly kind: typeof STATEMENT_ROW_KIND.pending;
  readonly line: number;
  readonly raw: string;
}

/** One data row of a statement. */
export type StatementRow = PostedRow | PendingRow;

/**
 * Read every data row with a profile. Any row that cannot be read fails the whole file.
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
    const row = readRow(record, header, profile);
    if (!row.ok) {
      return row;
    }
    rows.push(row.value);
  }
  return ok(rows);
}

/**
 * Read one data row.
 * @param record - The row.
 * @param header - The header cells, already checked to hold every column the profile reads.
 * @param profile - The profile.
 * @returns The row, or why it could not be read.
 */
function readRow(
  record: CsvRecord,
  header: readonly string[],
  profile: ProviderProfile,
): Result<StatementRow, ImportFailure> {
  const cell = (name: string): string => record.fields[findColumn(header, name) ?? -1] ?? '';
  const { columns, pending } = profile;
  const { line, raw } = record;
  if (pending !== undefined) {
    const status = foldHeader(cell(pending.column));
    if (pending.values.some((value) => foldHeader(value) === status)) {
      return ok({ kind: STATEMENT_ROW_KIND.pending, line, raw });
    }
  }
  const date = parseDateColumns(columns.date, cell);
  if (date === null) {
    const [dateColumn = ''] = dateColumnNames(columns.date);
    return err(importFailure(IMPORT_FAILURE_CODE.badDate, line, dateColumn));
  }
  const amount = readAmount(record, cell, profile);
  if (!amount.ok) {
    return amount;
  }
  const balance = columns.balance === undefined ? ok(null) : parseAmountCell(cell(columns.balance));
  if (!balance.ok) {
    return err(importFailure(balance.error, line, columns.balance));
  }
  const description = columns.description
    .map((name) => cell(name).trim())
    .filter((text) => text !== '')
    .join(' ');
  const currency = columns.currency === undefined ? '' : cell(columns.currency).trim();
  return ok({
    kind: STATEMENT_ROW_KIND.posted,
    line,
    raw,
    date,
    description,
    amount: amount.value,
    balance: balance.value,
    currency: currency === '' ? null : currency,
    cells: unreadCells(record, header, profile),
  });
}

/**
 * @param record - The row.
 * @param header - The header cells.
 * @param profile - The profile.
 * @returns The row's cells in named columns the profile does not read, without the empty ones.
 */
function unreadCells(
  record: CsvRecord,
  header: readonly string[],
  profile: ProviderProfile,
): readonly SourceCell[] {
  const read = new Set(profileColumns(profile).map((name) => findColumn(header, name)));
  return header.flatMap((name, index) => {
    const [column, value] = [name.trim(), (record.fields[index] ?? '').trim()];
    return read.has(index) || column === '' || value === '' ? [] : [{ column, value }];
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
