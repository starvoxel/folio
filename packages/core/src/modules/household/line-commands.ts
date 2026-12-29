// ------------------------------
// line-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands that categorize by hand: a line's category (C1.11), a split (C1.13) and a note
 * (C1.16), with their refusal codes and planners.
 */

import type { BudgetModel } from '../../budget/model.js';
import type { Planned, Planners } from '../../commands/planner.js';
import type { Id } from '../../domain/id.js';
import { money, type Money } from '../../domain/money.js';
import { err, ok } from '../../support/result.js';
import { liveCategoryProblem, type CategoryFailureCode } from './category-commands.js';
import { editTransaction, type TransactionFailureCode } from './transaction-commands.js';
import { lineByHand, type LineRef, type Transaction } from './transaction.js';
import { transferAnswers } from './transfer-answers.js';
import { TRANSFER_FAILURE } from './transfer-commands.js';

/** The kinds of the line commands. */
export const LINE_COMMAND = {
  setLineCategory: 'setLineCategory',
  splitTransaction: 'splitTransaction',
  setTransactionNote: 'setTransactionNote',
} as const;

/** Why only a line command can be refused. */
export const LINE_FAILURE = {
  splitNotExact: 'splitNotExact',
  splitLineEmpty: 'splitLineEmpty',
  /** A line that is in a transfer keeps its place and amount, so the transfer stays true. */
  splitChangesTransfer: 'splitChangesTransfer',
} as const;

/** Every code that only a household command refuses a line command with. */
export type LineFailureCode =
  | (typeof LINE_FAILURE)[keyof typeof LINE_FAILURE]
  | typeof TRANSFER_FAILURE.unknownLine
  | CategoryFailureCode
  | TransactionFailureCode;

/** One share of a split, as the person typed it. */
export interface SplitLine {
  readonly amount: Money;
  /** Null for a share still to be categorized. */
  readonly categoryId: Id<'Category'> | null;
}

/** The commands on a transaction's lines. */
export type LineCommand =
  | {
      /** The category is then set by hand, so no rule changes it (C1.11). */
      readonly kind: typeof LINE_COMMAND.setLineCategory;
      readonly line: LineRef;
      readonly categoryId: Id<'Category'>;
    }
  | {
      readonly kind: typeof LINE_COMMAND.splitTransaction;
      readonly id: Id<'Transaction'>;
      /** The whole new set of lines; one line undoes a split. */
      readonly lines: readonly SplitLine[];
    }
  | {
      readonly kind: typeof LINE_COMMAND.setTransactionNote;
      readonly id: Id<'Transaction'>;
      /** Empty removes the note. */
      readonly note: string;
    };

/** One line command. */
type CommandOf<K extends LineCommand['kind']> = Extract<LineCommand, { readonly kind: K }>;

/** The function that plans each line command. */
export const LINE_PLANNERS: Planners<LineCommand, LineFailureCode> = {
  [LINE_COMMAND.setLineCategory]: planSetLineCategory,
  [LINE_COMMAND.splitTransaction]: planSplit,
  [LINE_COMMAND.setTransactionNote]: planSetNote,
};

/**
 * @param model - The model.
 * @param command - The category command.
 * @returns The plan.
 */
function planSetLineCategory(
  model: BudgetModel,
  command: CommandOf<typeof LINE_COMMAND.setLineCategory>,
): Planned<LineFailureCode> {
  const { line, categoryId } = command;
  const problem = liveCategoryProblem(model, categoryId);
  if (problem !== null) {
    return err({ code: problem });
  }
  return editTransaction<LineFailureCode>(model, line.transactionId, (before) => {
    const chosen = before.lines[line.line];
    if (chosen === undefined) {
      return err({ code: TRANSFER_FAILURE.unknownLine });
    }
    return ok({
      ...before,
      lines: before.lines.map((held) =>
        held === chosen ? lineByHand(held.amount, categoryId) : held,
      ),
    });
  });
}

/**
 * Replace a transaction's lines. They must add up to its amount.
 * @param model - The model.
 * @param command - The split command.
 * @returns The plan.
 */
function planSplit(
  model: BudgetModel,
  command: CommandOf<typeof LINE_COMMAND.splitTransaction>,
): Planned<LineFailureCode> {
  const { id, lines } = command;
  for (const { categoryId } of lines) {
    const problem = categoryId === null ? null : liveCategoryProblem(model, categoryId);
    if (problem !== null) {
      return err({ code: problem });
    }
  }
  if (lines.length > 1 && lines.some((line) => line.amount === 0)) {
    return err({ code: LINE_FAILURE.splitLineEmpty });
  }
  return editTransaction<LineFailureCode>(model, id, (before) => {
    if (lines.length === 0 || totalOf(lines) !== before.amount) {
      return err({ code: LINE_FAILURE.splitNotExact });
    }
    return keepsTransfers(model, before, lines)
      ? ok({ ...before, lines: lines.map((line) => lineByHand(line.amount, line.categoryId)) })
      : err({ code: LINE_FAILURE.splitChangesTransfer });
  });
}

/**
 * @param lines - The shares.
 * @returns Their total, or null when it is not a safe amount.
 */
function totalOf(lines: readonly SplitLine[]): Money | null {
  const cents = lines.reduce((sum, line) => sum + line.amount, 0);
  return Number.isSafeInteger(cents) ? money(cents) : null;
}

/**
 * Transfers name a line by its position, so one in a transfer has to stay where it is.
 * @param model - The model.
 * @param before - The transaction.
 * @param lines - Its new lines.
 * @returns True when each line in a transfer keeps its position and amount.
 */
function keepsTransfers(
  model: BudgetModel,
  before: Transaction,
  lines: readonly SplitLine[],
): boolean {
  const { isDecided } = transferAnswers(model);
  return before.lines.every(
    (held, line) =>
      !isDecided({ transactionId: before.id, line }) || lines[line]?.amount === held.amount,
  );
}

/**
 * @param model - The model.
 * @param command - The note command.
 * @returns The plan.
 */
function planSetNote(
  model: BudgetModel,
  command: CommandOf<typeof LINE_COMMAND.setTransactionNote>,
): Planned<LineFailureCode> {
  const note = command.note.trim();
  return editTransaction<LineFailureCode>(model, command.id, (before) =>
    ok({ ...before, note: note === '' ? null : note }),
  );
}
