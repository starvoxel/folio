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
  isUnresolvedAt,
  ROW_FATE,
  rowFate,
  SUSPICIOUS_MESSAGES,
  type BudgetModel,
  type Category,
  type DraftRow,
  type ImportDraft,
  type PendingMatch,
  type LocalDate,
  type MonthSummary,
} from '@folio/core';

import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel, formatMonthLabel } from '../../../app/month-label.js';
import type { RowMark } from '../../../ui/fluent/index.js';
import { IMPORT_TEXT, ROW_MARK_TEXT } from './import-messages.js';

/**
 * Say what happens to a row and why: skipped, kept or new, then any suspicious flag with its
 * reason (I1.8, I1.11, I1.20). A pending row says so, and so does one that matches a pending
 * transaction (I1.26).
 * @param row - The row.
 * @returns The marks, at least one.
 */
export function rowMarks(row: DraftRow): readonly RowMark[] {
  return [
    { label: fateOf(row), tone: 'plain' },
    ...(row.isPending ? [{ label: ROW_MARK_TEXT.pending, tone: 'plain' } as const] : []),
    ...matchMarks(row),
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
 * @param row.pendingMatch - The pending transaction it matches.
 * @returns The mark that names that transaction, or none.
 */
function matchMarks({ pendingMatch }: DraftRow): readonly RowMark[] {
  if (pendingMatch === null) {
    return [];
  }
  const { date, description, amount, isSure, changesSplit } = pendingMatch;
  const detail = IMPORT_TEXT.pendingMatch(formatDayLabel(date), description, formatMoney(amount));
  return [
    {
      label: ROW_MARK_TEXT[matchLabel(pendingMatch)],
      tone: isSure ? 'plain' : 'warning',
      detail: changesSplit ? `${detail} ${IMPORT_TEXT.changesSplit}` : detail,
    },
  ];
}

/**
 * @param match - The match.
 * @returns The text that says how sure it is and what stops it, so colour is never the only cue.
 */
function matchLabel(match: PendingMatch): keyof typeof ROW_MARK_TEXT {
  if (match.lockedMonth !== null) {
    return match.isSure ? 'pendingMatchLocked' : 'pendingMaybeLocked';
  }
  if (match.pairLockedMonth !== null) {
    return 'pendingMaybePairLocked';
  }
  return match.isSure ? 'pendingMatch' : 'pendingMaybe';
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
  return transferSuggestion.lockedMonth === null
    ? [{ label: ROW_MARK_TEXT.transfer, tone: 'plain' }]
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
  const fate = rowFate(row);
  if (fate === ROW_FATE.skip) {
    return row.pendingMatch === null ? ROW_MARK_TEXT.skipped : ROW_MARK_TEXT.alreadyCounted;
  }
  return fate === ROW_FATE.replace ? ROW_MARK_TEXT.replaces : ROW_MARK_TEXT.toAdd;
}

/**
 * Tell whether the person chooses if a row is used: in an open month, a duplicate (I1.8), a pending
 * row (I1.9), or one a closed month may already count (I1.26).
 * @param row - The row.
 * @returns True when the row shows a Keep checkbox.
 */
export function canChoose(row: DraftRow): boolean {
  const isMatchLocked = row.pendingMatch !== null && row.pendingMatch.lockedMonth !== null;
  return !row.isInLockedMonth && (row.isDuplicate || row.isPending || isMatchLocked);
}

/**
 * Write a row's date, description, amount and suggested category (I1.7). A row that replaces a
 * pending transaction leaves the category it has.
 * @param row - The row.
 * @param categoryNames - The name of each category, by id.
 * @returns The text of each column.
 */
export function rowTexts(
  row: DraftRow,
  categoryNames: ReadonlyMap<Category['id'], string>,
): Readonly<Record<'date' | 'description' | 'amount' | 'category', string>> {
  const suggested = row.suggestedCategory;
  return {
    date: formatDayLabel(row.date),
    description: row.description,
    amount: formatMoney(row.amount),
    category:
      rowFate(row) === ROW_FATE.replace
        ? IMPORT_TEXT.keepsCategory
        : ((suggested === null ? undefined : categoryNames.get(suggested.categoryId)) ??
          IMPORT_TEXT.uncategorized),
  };
}

/**
 * Write what one month gets.
 * @param summary - The month's summary.
 * @returns The text of each column of the month table.
 */
export function monthTexts(
  summary: MonthSummary,
): Readonly<
  Record<'month' | 'added' | 'replaced' | 'moneyIn' | 'moneyOut' | 'duplicates' | 'skipped', string>
> {
  return {
    month: formatMonthLabel(summary.month),
    added: String(summary.added),
    replaced: String(summary.replaced),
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
  pendingLocked: 'pendingLocked',
  pendingPairLocked: 'pendingPairLocked',
  unresolved: 'unresolved',
  pending: 'pending',
} as const;

/** A warning above the preview. None of them stops the import. */
export interface ImportWarning {
  readonly id: (typeof IMPORT_WARNING)[keyof typeof IMPORT_WARNING];
  readonly text: string;
}

/**
 * Collect the warnings a draft calls for: missing days (I1.13), rows in a closed month (I1.11),
 * transfers whose other side is in one (T1.12), and pending transactions that a closed month keeps,
 * that never posted (I1.27) or that could not be read (I1.9).
 * @param draft - The draft.
 * @param unresolved - How many pending transactions will be unresolved after the import.
 * @returns The warnings, most important first.
 */
export function warningsOf(draft: ImportDraft, unresolved: number): readonly ImportWarning[] {
  const { coverage, pendingUnread } = draft;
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
  const lockedMatches = draft.rows.flatMap(({ pendingMatch, isInLockedMonth }) =>
    pendingMatch === null ||
    pendingMatch.isSure ||
    pendingMatch.lockedMonth === null ||
    isInLockedMonth
      ? []
      : [pendingMatch.lockedMonth],
  );
  if (lockedMatches.length > 0) {
    const months = [...new Set(lockedMatches)].sort().map(formatMonthLabel).join(', ');
    const text = IMPORT_TEXT.pendingLocked(lockedMatches.length, months);
    warnings.push({ id: IMPORT_WARNING.pendingLocked, text });
  }
  const lockedPairs = draft.rows.flatMap(({ pendingMatch, isInLockedMonth }) =>
    isInLockedMonth || pendingMatch?.lockedMonth !== null || pendingMatch.pairLockedMonth === null
      ? []
      : [pendingMatch.pairLockedMonth],
  );
  if (lockedPairs.length > 0) {
    const months = [...new Set(lockedPairs)].sort().map(formatMonthLabel).join(', ');
    const text = IMPORT_TEXT.pendingPairLocked(lockedPairs.length, months);
    warnings.push({ id: IMPORT_WARNING.pendingPairLocked, text });
  }
  if (unresolved > 0) {
    warnings.push({ id: IMPORT_WARNING.unresolved, text: IMPORT_TEXT.unresolved(unresolved) });
  }
  if (pendingUnread > 0) {
    warnings.push({ id: IMPORT_WARNING.pending, text: IMPORT_TEXT.pendingRows(pendingUnread) });
  }
  return warnings;
}

/**
 * Work out how far the account's data runs once the draft is imported (I1.12). Pending rows do not
 * move it (I1.9).
 * @param draft - The draft.
 * @param before - How far it runs now, or null with no data.
 * @returns The later of that date and the last row to be added; null when there is neither.
 */
export function dataThroughAfter(draft: ImportDraft, before: LocalDate | null): LocalDate | null {
  return draft.rows.reduce<LocalDate | null>(
    (latest, row) =>
      row.isIncluded && !row.isPending && (latest === null || row.date > latest)
        ? row.date
        : latest,
    before,
  );
}

/**
 * Count the pending transactions of the account that should have posted by the time the draft is
 * imported (I1.27).
 * @param draft - The draft.
 * @param model - The budget it is staged against.
 * @param before - How far the account's data runs now, or null with no data.
 * @returns How many, of those it has and those the draft adds.
 */
export function unresolvedAfter(
  draft: ImportDraft,
  model: BudgetModel,
  before: LocalDate | null,
): number {
  const through = dataThroughAfter(draft, before);
  const used = draft.rows.filter((row) => row.isIncluded);
  const gone = new Set([
    ...used.flatMap((row) =>
      row.isReplacing && row.pendingMatch !== null ? [row.pendingMatch.transactionId] : [],
    ),
    ...draft.missing.flatMap((missing) => (missing.isCleared ? [missing.id] : [])),
  ]);
  const held = model.transactions.filter(
    ({ id, pending, accountId }) => pending && accountId === draft.accountId && !gone.has(id),
  );
  const { pendingWaitDays } = model.householdPreferences;
  return [...held, ...used.filter((row) => row.isPending)].filter((row) =>
    isUnresolvedAt(row.date, through, pendingWaitDays),
  ).length;
}
