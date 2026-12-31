// ------------------------------
// confirm-import.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Turns an `ImportDraft` into the command that confirms it: the transactions of the rows it
 * includes and the known balances of its balance column (I1.17).
 */

import { newId, type IdSource } from '../../../domain/id.js';
import {
  dayNumber,
  yearMonthOf,
  type LocalDate,
  type YearMonth,
} from '../../../domain/local-date.js';
import { subtractMoney } from '../../../domain/money.js';
import { OBSERVATION_SOURCE } from '../../../shared/observation.js';
import { lineByRule, type Transaction } from '../transaction.js';
import type { PendingReplacement } from '../pending-commands.js';
import { ROW_FATE, rowFate, type DraftRow, type ImportDraft } from './stage-import.js';
import type { Command } from '../../../commands/command.js';
import { TRANSACTION_COMMAND } from '../transaction-commands.js';

/** The command that confirms a draft. */
export type ConfirmImportCommand = Extract<
  Command,
  { kind: typeof TRANSACTION_COMMAND.confirmImport }
>;

/** A draft row that carries a balance. */
type BalanceRow = DraftRow & { readonly balance: NonNullable<DraftRow['balance']> };

/**
 * Build the command that confirms a draft. Pure apart from the ids it draws.
 * @param draft - The draft as the preview shows it, with the person's keep and skip choices.
 * @param fileHash - SHA-256 of the file's bytes, for each row's source fingerprint (AD-8).
 * @param ids - Supplies a fresh UUID for each new record.
 * @returns The command: a transaction per added row and a replacement per row that settles a pending
 *   one, in file order, and the known balances.
 */
export function confirmImportCommand(
  draft: ImportDraft,
  fileHash: string,
  ids: IdSource,
): ConfirmImportCommand {
  return {
    kind: TRANSACTION_COMMAND.confirmImport,
    accountId: draft.accountId,
    providerId: draft.providerId,
    transactions: draft.rows
      .filter((row) => rowFate(row) === ROW_FATE.add)
      .map((row) => transactionOf(row, draft, fileHash, newId<'Transaction'>(ids))),
    replacements: draft.rows
      .filter((row) => rowFate(row) === ROW_FATE.replace)
      .flatMap((row) => replacementOf(row, fileHash)),
    importedOn: draft.importedOn,
    relisted: draft.relisted,
    cleared: draft.missing.filter((held) => held.isCleared).map((held) => held.id),
    knownBalances: knownBalancesOf(draft).map((row) => ({
      id: newId<'Observation'>(ids),
      subject: draft.accountId,
      date: row.date,
      value: row.balance,
      source: OBSERVATION_SOURCE.imported,
    })),
  };
}

/**
 * @param row - A draft row that replaces a pending transaction.
 * @param fileHash - The file's hash.
 * @returns The replacement; none when the row matches no pending transaction.
 */
function replacementOf(row: DraftRow, fileHash: string): readonly PendingReplacement[] {
  const { pendingMatch, date, description, amount, line, raw, isPending, suspicious } = row;
  return pendingMatch === null
    ? []
    : [
        {
          id: pendingMatch.transactionId,
          date,
          description,
          merchantCategory: row.merchantCategory,
          amount,
          source: { fileHash, line, raw },
          pending: isPending,
          suspicious,
          category: row.suggestedCategory,
        },
      ];
}

/**
 * @param row - An added draft row.
 * @param draft - Its draft.
 * @param fileHash - The file's hash.
 * @param id - The new transaction's id.
 * @returns The transaction, unsplit, with the rules seam's category if it gave one.
 */
function transactionOf(
  row: DraftRow,
  draft: ImportDraft,
  fileHash: string,
  id: Transaction['id'],
): Transaction {
  return {
    id,
    accountId: draft.accountId,
    date: row.date,
    description: row.description,
    merchantCategory: row.merchantCategory,
    amount: row.amount,
    source: { fileHash, line: row.line, raw: row.raw },
    pending: row.isPending,
    pendingSeenOn: row.isPending ? draft.importedOn : null,
    lines: [lineByRule(row.amount, row.suggestedCategory)],
    suspicious: row.suspicious.length === 0 ? null : { codes: row.suspicious, dismissed: false },
    fraud: null,
    note: null,
  };
}

/**
 * Pick the rows whose balance is kept as a known balance (I1.17): for each month outside the locked
 * ones, the balance at the end of its latest day that has one. A balance is a fact from the bank, so
 * duplicate and skipped rows count; a day whose closing row cannot be told is left out.
 * @param draft - The draft.
 * @returns One row per month at most, earliest month first.
 */
export function knownBalancesOf(draft: ImportDraft): readonly BalanceRow[] {
  const rows = draft.rows.filter(
    (row): row is BalanceRow => row.balance !== null && !row.isInLockedMonth,
  );
  const latestDay = new Map<YearMonth, LocalDate>();
  for (const row of rows) {
    const month = yearMonthOf(row.date);
    const seen = latestDay.get(month);
    if (seen === undefined || row.date > seen) {
      latestDay.set(month, row.date);
    }
  }
  const direction = fileDirection(draft.rows.filter((row) => !row.isPending));
  return [...latestDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, day]) =>
      closingRow(
        rows.filter((row) => row.date === day),
        direction,
      ),
    )
    .filter((row): row is BalanceRow => row !== null);
}

/** Which way a file's rows run in time; `unknown` when its first and last rows share a date. */
const DIRECTION = { ascending: 'ascending', descending: 'descending', unknown: 'unknown' } as const;

/** One of the values of `DIRECTION`. */
type Direction = (typeof DIRECTION)[keyof typeof DIRECTION];

/**
 * @param rows - The posted rows, in file order; a bank may list its pending ones apart.
 * @returns The order the file lists its dates in.
 */
function fileDirection(rows: readonly DraftRow[]): Direction {
  const first = rows[0];
  const last = rows.at(-1);
  if (first === undefined || last === undefined || first.date === last.date) {
    return DIRECTION.unknown;
  }
  return dayNumber(first.date) < dayNumber(last.date) ? DIRECTION.ascending : DIRECTION.descending;
}

/**
 * Find the row whose balance closes a day. By the file's direction it is the day's last or first
 * row; without one, it is the only row no other row of the day follows, where a row follows another
 * when its balance less its amount is the other's balance.
 * @param day - The day's rows with a balance, in file order.
 * @param direction - The file's direction.
 * @returns The closing row, or null when it cannot be told.
 */
function closingRow(day: readonly BalanceRow[], direction: Direction): BalanceRow | null {
  if (direction === DIRECTION.ascending) {
    return day.at(-1) ?? null;
  }
  if (direction === DIRECTION.descending) {
    return day[0] ?? null;
  }
  const closing = day.filter(
    (row) =>
      !day.some(
        (other) => other !== row && subtractMoney(other.balance, other.amount) === row.balance,
      ),
  );
  return closing.length === 1 ? (closing[0] ?? null) : null;
}
