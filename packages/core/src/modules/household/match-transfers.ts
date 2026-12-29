// ------------------------------
// match-transfers.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Finds likely transfers in a budget (T1.1): among everything it holds, or for the rows of an import
 * before they are added. A side in a locked month is reported and never paired (T1.12).
 */

import type { BudgetModel } from '../../budget/model.js';
import { yearMonthOf, type YearMonth } from '../../domain/local-date.js';
import type { SeamRow, TransfersSeam, TransferSuggestion } from './import/import-seams.js';
import {
  suggestPairs,
  undecidedLines,
  type FileLine,
  type PairableLine,
  type PairSuggestion,
} from './suggest-pairs.js';
import { transferAnswers } from './transfer-answers.js';

/** Two lines of the budget that look like one transfer. */
export interface TransferMatch extends PairSuggestion<FileLine> {
  /** The locked month one side is in, so the two cannot be paired; null when both are open. */
  readonly lockedMonth: YearMonth | null;
}

/**
 * Find every likely transfer in the budget. Two lines that are both in locked months are left out:
 * nothing about them can change.
 * @param model - The model.
 * @param lockedMonths - The months that are locked.
 * @returns The matches, closest dates first.
 */
export function findTransfers(
  model: BudgetModel,
  lockedMonths: readonly YearMonth[],
): readonly TransferMatch[] {
  const answers = transferAnswers(model);
  const locked = new Set(lockedMonths);
  return suggestPairs({
    lines: undecidedLines(model, answers.isDecided),
    windowDays: model.householdPreferences.transferWindowDays,
    isDismissed: (from, to) => answers.isDismissed(from.ref, to.ref),
  }).flatMap((pair) => {
    const months = [yearMonthOf(pair.from.date), yearMonthOf(pair.to.date)];
    return months.every((month) => locked.has(month))
      ? []
      : [{ ...pair, lockedMonth: months.find((month) => locked.has(month)) ?? null }];
  });
}

/** A line in the search for an import: one of the budget, or a row not added yet. */
type ImportLine = PairableLine &
  (
    | { readonly kind: 'file'; readonly line: FileLine }
    | { readonly kind: 'row'; readonly at: number }
  );

/**
 * Make the transfers part of import staging. The rows are searched together with the budget's lines
 * and after them, as they would be once imported, so the preview suggests what the budget will.
 * @param model - The model.
 * @param lockedMonths - The months that are locked.
 * @returns The seam.
 */
export function transfersSeam(
  model: BudgetModel,
  lockedMonths: readonly YearMonth[],
): TransfersSeam {
  return { suggestTransfers: (rows) => suggestFor(rows, model, lockedMonths) };
}

/**
 * @param rows - The rows being imported.
 * @param model - The model.
 * @param lockedMonths - The months that are locked.
 * @returns The best match of each row, or null, in the rows' order.
 */
function suggestFor(
  rows: readonly SeamRow[],
  model: BudgetModel,
  lockedMonths: readonly YearMonth[],
): readonly (TransferSuggestion | null)[] {
  const answers = transferAnswers(model);
  const held = undecidedLines(model, answers.isDecided).map((line): ImportLine => ({
    ...line,
    kind: 'file',
    line,
  }));
  const added = rows.map((row, at): ImportLine => ({ ...row, kind: 'row', at }));
  const found = new Map<number, TransferSuggestion>();
  const pairs = suggestPairs({
    lines: [...held, ...added],
    windowDays: model.householdPreferences.transferWindowDays,
    isDismissed: (from, to) =>
      from.kind === 'file' && to.kind === 'file' && answers.isDismissed(from.line.ref, to.line.ref),
  });
  for (const { from, to, isBest } of pairs) {
    const [row, other] = from.kind === 'row' ? [from, to] : [to, from];
    // The rows are all of one account, so a pair never has two of them.
    if (isBest && row.kind === 'row' && other.kind === 'file') {
      const month = yearMonthOf(other.date);
      found.set(row.at, {
        counterpart: other.line.ref,
        date: other.date,
        lockedMonth: lockedMonths.includes(month) ? month : null,
      });
    }
  }
  return rows.map((_row, at) => found.get(at) ?? null);
}
