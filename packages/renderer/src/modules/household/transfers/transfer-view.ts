// ------------------------------
// transfer-view.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * What the Transfers view lists, worked out from the budget: the suggestions and decisions in one
 * list (T1.2), and the transactions of a month that no transfer covers yet.
 */

import {
  lineKey,
  openLines,
  TRANSFER_DECISION,
  yearMonthOf,
  type BudgetModel,
  type FileLine,
  type LineRef,
  type TransferDecision,
  type TransferMatch,
  type TransferOut,
  type YearMonth,
} from '@folio/core';

/** One line of a transaction as the view shows it. */
export interface TransferLine extends FileLine {
  readonly accountName: string;
  readonly description: string;
}

/** What a row of the list is. */
export const TRANSFER_ROW = {
  /** The closest match of both its sides. */
  suggested: 'suggested',
  /** A match with a closer one for either side (T1.10). */
  alternative: 'alternative',
  /** A match that cannot be paired while a side's month is closed (T1.12). */
  locked: 'locked',
  confirmed: 'confirmed',
  markedOut: 'markedOut',
} as const;

/** One row of the list. A side is null when a damaged file lost its transaction. */
export type TransferRow =
  | {
      readonly kind: typeof TRANSFER_ROW.suggested | typeof TRANSFER_ROW.alternative;
      readonly key: string;
      readonly from: TransferLine;
      readonly to: TransferLine;
    }
  | {
      readonly kind: typeof TRANSFER_ROW.locked;
      readonly key: string;
      readonly from: TransferLine;
      readonly to: TransferLine;
      readonly month: YearMonth;
    }
  | {
      readonly kind: typeof TRANSFER_ROW.confirmed;
      readonly key: TransferDecision['id'];
      readonly from: TransferLine | null;
      readonly to: TransferLine | null;
    }
  | {
      readonly kind: typeof TRANSFER_ROW.markedOut;
      readonly key: TransferDecision['id'];
      readonly from: TransferLine | null;
      readonly destination: TransferOut['destination'];
    };

/** Finds a line of the budget with its account's name; null when there is none. */
export type LineLookup = (ref: LineRef) => TransferLine | null;

/**
 * Index the budget's lines.
 * @param model - The model.
 * @returns The lookup.
 */
export function lineLookup(model: BudgetModel): LineLookup {
  const transactions = new Map(model.transactions.map((row) => [row.id, row]));
  const names = new Map(model.accounts.map(({ id, name }) => [id, name]));
  return (ref) => {
    const transaction = transactions.get(ref.transactionId);
    const line = transaction?.lines[ref.line];
    return transaction === undefined || line === undefined
      ? null
      : {
          ref,
          accountId: transaction.accountId,
          accountName: names.get(transaction.accountId) ?? '',
          date: transaction.date,
          description: transaction.description,
          amount: line.amount,
        };
  };
}

/** The order of the kinds in the list: what needs an answer first. */
const ROW_ORDER: Readonly<Record<TransferRow['kind'], number>> = {
  [TRANSFER_ROW.suggested]: 0,
  [TRANSFER_ROW.alternative]: 1,
  [TRANSFER_ROW.locked]: 2,
  [TRANSFER_ROW.confirmed]: 3,
  [TRANSFER_ROW.markedOut]: 3,
};

/**
 * List the suggestions and what was decided. Dismissed pairs are left out.
 * @param model - The model.
 * @param matches - The likely transfers found in it.
 * @param lineOf - Finds its lines.
 * @returns The suggestions first, then the decisions, each newest first.
 */
export function transferRows(
  model: BudgetModel,
  matches: readonly TransferMatch[],
  lineOf: LineLookup,
): readonly TransferRow[] {
  const suggestions = matches.flatMap((match): readonly TransferRow[] => {
    const [from, to] = [lineOf(match.from.ref), lineOf(match.to.ref)];
    if (from === null || to === null) {
      return [];
    }
    const sides = { key: `${lineKey(from.ref)}>${lineKey(to.ref)}`, from, to };
    if (match.lockedMonth !== null) {
      return [{ ...sides, kind: TRANSFER_ROW.locked, month: match.lockedMonth }];
    }
    return [{ ...sides, kind: match.isBest ? TRANSFER_ROW.suggested : TRANSFER_ROW.alternative }];
  });
  const decisions = model.transfers.flatMap((decision) => decisionRow(decision, lineOf));
  return [...suggestions, ...decisions].sort(
    (a, b) => ROW_ORDER[a.kind] - ROW_ORDER[b.kind] || newestFirst(dateOf(a), dateOf(b)),
  );
}

/**
 * @param decision - A stored decision.
 * @param lineOf - Finds the budget's lines.
 * @returns Its row, or none for a dismissal.
 */
function decisionRow(decision: TransferDecision, lineOf: LineLookup): readonly TransferRow[] {
  const from = lineOf(decision.from);
  if (decision.kind === TRANSFER_DECISION.markedOut) {
    const { id, destination } = decision;
    return [{ kind: TRANSFER_ROW.markedOut, key: id, from, destination }];
  }
  return decision.kind === TRANSFER_DECISION.confirmed
    ? [{ kind: TRANSFER_ROW.confirmed, key: decision.id, from, to: lineOf(decision.to) }]
    : [];
}

/**
 * @param row - A row.
 * @returns The day the money left, or arrived when that side is lost, or nothing.
 */
function dateOf(row: TransferRow): string {
  return row.from?.date ?? ('to' in row ? (row.to?.date ?? '') : '');
}

/**
 * @param a - One date.
 * @param b - Another.
 * @returns Below zero when `a` is the later.
 */
function newestFirst(a: string, b: string): number {
  return a === b ? 0 : a > b ? -1 : 1;
}

/**
 * List what can be paired or marked by hand in one month (T1.2, T1.13).
 * @param model - The model.
 * @param month - The month.
 * @param lineOf - Finds its lines.
 * @returns The lines, newest first.
 */
export function openLinesOf(
  model: BudgetModel,
  month: YearMonth,
  lineOf: LineLookup,
): readonly TransferLine[] {
  return openLines(model)
    .filter((line) => yearMonthOf(line.date) === month)
    .flatMap((line) => lineOf(line.ref) ?? [])
    .sort((a, b) => newestFirst(a.date, b.date));
}
