// ------------------------------
// import-rows.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Turns an import draft into what the preview's tables show, as pure functions. */

import {
  COVERAGE_KIND,
  SUSPICIOUS_MESSAGES,
  type Category,
  type DraftRow,
  type Id,
  type ImportDraft,
  type LocalDate,
  type MonthSummary,
} from '@folio/core';

import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel, formatMonthLabel } from '../../../app/month-label.js';
import type { RowMark } from '../../../ui/fluent/index.js';
import { IMPORT_TEXT, ROW_MARK_TEXT, transferDetail } from './import-messages.js';

/**
 * Say what happens to a row and why: skipped, kept or new, then any suspicious flag with its
 * reason (I1.8, I1.11, I1.20).
 * @param row - The row.
 * @returns The marks, at least one.
 */
export function rowMarks(row: DraftRow): readonly RowMark[] {
  return [
    { label: fateOf(row), tone: 'plain' },
    ...transferMarks(row),
    ...row.suspicious.map((code): RowMark => ({
      label: ROW_MARK_TEXT.suspicious,
      tone: 'warning',
      detail: SUSPICIOUS_MESSAGES[code],
    })),
  ];
}

/**
 * @param row - The row.
 * @param row.transferSuggestion - The other side it may match.
 * @returns The mark of a row that looks like a transfer (I1.14, T1.12), or none.
 */
function transferMarks({ transferSuggestion }: DraftRow): readonly RowMark[] {
  if (transferSuggestion === null) {
    return [];
  }
  const { date, lockedMonth } = transferSuggestion;
  return lockedMonth === null
    ? [
        {
          label: ROW_MARK_TEXT.transfer,
          tone: 'plain',
          detail: transferDetail(formatDayLabel(date)),
        },
      ]
    : [{ label: ROW_MARK_TEXT.transferLocked, tone: 'warning' }];
}

/**
 * @param row - The row.
 * @returns What the import does with it.
 */
function fateOf(row: DraftRow): string {
  if (row.isInLockedMonth) {
    return ROW_MARK_TEXT.locked;
  }
  if (row.isDuplicate) {
    return row.isIncluded ? ROW_MARK_TEXT.duplicateKept : ROW_MARK_TEXT.duplicate;
  }
  return ROW_MARK_TEXT.toAdd;
}

/**
 * Tell whether the person chooses if a row is added: only a duplicate in an open month (I1.8).
 * @param row - The row.
 * @returns True when the row shows a Keep checkbox.
 */
export function canChoose(row: DraftRow): boolean {
  return row.isDuplicate && !row.isInLockedMonth;
}

/**
 * Write a row's date, description, amount and suggested category (I1.7).
 * @param row - The row.
 * @param categoryNames - The name of each category, by id.
 * @returns The text of each column.
 */
export function rowTexts(
  row: DraftRow,
  categoryNames: ReadonlyMap<Category['id'], string>,
): Readonly<Record<'date' | 'description' | 'amount' | 'category', string>> {
  const suggested: Id<'Category'> | null = row.suggestedCategory;
  return {
    date: formatDayLabel(row.date),
    description: row.description,
    amount: formatMoney(row.amount),
    category:
      (suggested === null ? undefined : categoryNames.get(suggested)) ?? IMPORT_TEXT.uncategorized,
  };
}

/**
 * Write what one month gets.
 * @param summary - The month's summary.
 * @returns The text of each column of the month table.
 */
export function monthTexts(
  summary: MonthSummary,
): Readonly<Record<'month' | 'added' | 'moneyIn' | 'moneyOut' | 'duplicates' | 'skipped', string>> {
  return {
    month: formatMonthLabel(summary.month),
    added: String(summary.added),
    moneyIn: formatMoney(summary.moneyIn),
    moneyOut: formatMoney(summary.moneyOut),
    duplicates: String(summary.duplicates),
    skipped: String(summary.lockedSkipped),
  };
}

/** The warnings a preview can carry. */
export const IMPORT_WARNING = {
  gap: 'gap',
  locked: 'locked',
  lockedTransfers: 'lockedTransfers',
  pending: 'pending',
} as const;

/** A warning above the preview. None of them stops the import. */
export interface ImportWarning {
  readonly id: (typeof IMPORT_WARNING)[keyof typeof IMPORT_WARNING];
  readonly text: string;
}

/**
 * Collect the warnings a draft calls for: missing days (I1.13), rows in a closed month (I1.11),
 * transfers whose other side is in one (T1.12) and pending rows left out (I1.9).
 * @param draft - The draft.
 * @returns The warnings, most important first.
 */
export function warningsOf(draft: ImportDraft): readonly ImportWarning[] {
  const { coverage, pendingDropped } = draft;
  const locked = draft.months.reduce((sum, month) => sum + month.lockedSkipped, 0);
  const warnings: ImportWarning[] = [];
  if (coverage.kind === COVERAGE_KIND.gap) {
    const text = IMPORT_TEXT.gap(
      formatDayLabel(coverage.coveredThrough),
      formatDayLabel(coverage.firstDate),
    );
    warnings.push({ id: IMPORT_WARNING.gap, text });
  }
  if (locked > 0) {
    warnings.push({ id: IMPORT_WARNING.locked, text: IMPORT_TEXT.lockedRows(locked) });
  }
  const lockedSides = draft.rows.flatMap(({ transferSuggestion }) =>
    transferSuggestion?.lockedMonth == null ? [] : [transferSuggestion.lockedMonth],
  );
  if (lockedSides.length > 0) {
    const months = [...new Set(lockedSides)].sort().map(formatMonthLabel).join(', ');
    const text = IMPORT_TEXT.lockedTransfers(lockedSides.length, months);
    warnings.push({ id: IMPORT_WARNING.lockedTransfers, text });
  }
  if (pendingDropped > 0) {
    warnings.push({ id: IMPORT_WARNING.pending, text: IMPORT_TEXT.pendingRows(pendingDropped) });
  }
  return warnings;
}

/**
 * Work out how far the account's data runs once the draft is imported (I1.12).
 * @param draft - The draft.
 * @param before - How far it runs now, or null with no data.
 * @returns The later of that date and the last row to be added; null when there is neither.
 */
export function dataThroughAfter(draft: ImportDraft, before: LocalDate | null): LocalDate | null {
  return draft.rows.reduce<LocalDate | null>(
    (latest, row) => (row.isIncluded && (latest === null || row.date > latest) ? row.date : latest),
    before,
  );
}
