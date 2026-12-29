// ------------------------------
// recategorize.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Changes the category of many lines in one command: saving a rule, or archiving a category. Locked
 * months are left as they are (C1.12).
 */

import type { BudgetModel } from '../../budget/model.js';
import type { ChangePart, PartOf } from '../../commands/change-set.js';
import type { Planned } from '../../commands/planner.js';
import { yearMonthOf, type YearMonth } from '../../domain/local-date.js';
import { ok } from '../../support/result.js';
import { HOUSEHOLD_CHANGE } from './changes.js';
import type { LineRef, Transaction, TransactionLine } from './transaction.js';

/** A line before and after a change of its category. */
export interface RecategorizedLine extends LineRef {
  readonly before: TransactionLine;
  readonly after: TransactionLine;
}

/**
 * Work out a new category for every line outside the locked months.
 * @param model - The model.
 * @param lockedMonths - The months left as they are.
 * @param change - Gives a line's new state, or the same line when it does not change.
 * @returns The lines that change, in the order of the transactions.
 */
export function recategorizeOpenLines(
  model: BudgetModel,
  lockedMonths: readonly YearMonth[],
  change: (line: TransactionLine, transaction: Transaction) => TransactionLine,
): readonly RecategorizedLine[] {
  const locked = new Set(lockedMonths);
  return model.transactions
    .filter((transaction) => !locked.has(yearMonthOf(transaction.date)))
    .flatMap((transaction) =>
      transaction.lines.flatMap((before, line) => {
        const after = change(before, transaction);
        return after === before ? [] : [{ transactionId: transaction.id, line, before, after }];
      }),
    );
}

/**
 * Plan a change of rules or categories together with the lines it recategorizes (AD-5).
 * @param model - The model.
 * @param globalParts - The rules and categories that change; no month owns them.
 * @param lines - The lines that change.
 * @returns The plan: one more part for each transaction, tagged with its month.
 */
export function planWithLines(
  model: BudgetModel,
  globalParts: readonly ChangePart[],
  lines: readonly RecategorizedLine[],
): Planned {
  const byTransaction = new Map<string, Map<number, TransactionLine>>();
  for (const { transactionId, line, after } of lines) {
    const changed = byTransaction.get(transactionId) ?? new Map<number, TransactionLine>();
    byTransaction.set(transactionId, changed.set(line, after));
  }
  const parts = model.transactions.flatMap(
    (value, index): PartOf<typeof HOUSEHOLD_CHANGE.transaction>[] => {
      const changed = byTransaction.get(value.id);
      if (changed === undefined) {
        return [];
      }
      const after = {
        ...value,
        lines: value.lines.map((line, position) => changed.get(position) ?? line),
      };
      return [
        {
          kind: HOUSEHOLD_CHANGE.transaction,
          scope: yearMonthOf(value.date),
          before: { index, value },
          after: { index, value: after },
        },
      ];
    },
  );
  return ok({
    parts: [...globalParts, ...parts],
    touchedMonths: [...new Set(parts.map((part) => part.scope))].sort(),
  });
}
