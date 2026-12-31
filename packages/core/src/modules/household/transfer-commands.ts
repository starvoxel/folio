// ------------------------------
// transfer-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands that decide transfers (T1.2, T1.13): confirm, dismiss and unpair a pair, and mark or
 * unmark a transfer out, with their refusal codes and planners.
 */

import type { BudgetModel } from '../../budget/model.js';
import { GLOBAL_SCOPE, partMonths, type ChangePart } from '../../commands/change-set.js';
import { FAILURE, type PlainFailureCode } from '../../commands/failure.js';
import type { Planned, Planners } from '../../commands/planner.js';
import type { Id } from '../../domain/id.js';
import { yearMonthOf, type YearMonth } from '../../domain/local-date.js';
import { err, ok, type Result } from '../../support/result.js';
import { lineKey, type LineRef, type Transaction, type TransactionLine } from './transaction.js';
import { transferAnswers } from './transfer-answers.js';
import {
  TRANSFER_DECISION,
  type PairDecision,
  type TransferDecision,
  type TransferDestination,
} from './transfer-decision.js';
import { HOUSEHOLD_CHANGE } from './changes.js';

/** The kinds of the transfer commands. */
export const TRANSFER_COMMAND = {
  confirmPair: 'confirmPair',
  dismissPair: 'dismissPair',
  unpair: 'unpair',
  markTransferOut: 'markTransferOut',
  unmarkTransferOut: 'unmarkTransferOut',
} as const;

/** Why only a transfer command can be refused. */
export const TRANSFER_FAILURE = {
  unknownLine: 'unknownLine',
  unknownTransfer: 'unknownTransfer',
  fraudLine: 'fraudLine',
  sameAccount: 'sameAccount',
  notOpposite: 'notOpposite',
  notMoneyOut: 'notMoneyOut',
  alreadyDecided: 'alreadyDecided',
  alreadyDismissed: 'alreadyDismissed',
} as const;

/** One of the values of `TRANSFER_FAILURE`. */
export type TransferFailureCode = (typeof TRANSFER_FAILURE)[keyof typeof TRANSFER_FAILURE];

/** The two lines of a pair, and the id of the decision about them. */
interface PairCommandFields {
  readonly id: Id<'TransferDecision'>;
  /** The side the money left. */
  readonly from: LineRef;
  /** The side it reached. */
  readonly to: LineRef;
}

/** The commands on transfers. */
export type TransferCommand =
  | ({
      /** Confirms a suggestion, or two lines picked by hand however far apart they are. */
      readonly kind: typeof TRANSFER_COMMAND.confirmPair;
    } & PairCommandFields)
  | ({ readonly kind: typeof TRANSFER_COMMAND.dismissPair } & PairCommandFields)
  | { readonly kind: typeof TRANSFER_COMMAND.unpair; readonly id: Id<'TransferDecision'> }
  | {
      readonly kind: typeof TRANSFER_COMMAND.markTransferOut;
      readonly id: Id<'TransferDecision'>;
      readonly from: LineRef;
      readonly destination: TransferDestination;
    }
  | {
      readonly kind: typeof TRANSFER_COMMAND.unmarkTransferOut;
      readonly id: Id<'TransferDecision'>;
    };

/** One transfer command. */
type CommandOf<K extends TransferCommand['kind']> = Extract<TransferCommand, { readonly kind: K }>;

/** A step's result, or the code that refuses the command. */
type Checked<T> = Result<
  T,
  { readonly code: PlainFailureCode } | { readonly code: TransferFailureCode }
>;

/** A line of the file with its transaction. */
interface FoundLine {
  readonly transaction: Transaction;
  readonly line: TransactionLine;
}

/** The function that plans each transfer command. */
export const TRANSFER_PLANNERS: Planners<TransferCommand, TransferFailureCode> = {
  [TRANSFER_COMMAND.confirmPair]: planConfirmPair,
  [TRANSFER_COMMAND.dismissPair]: planDismissPair,
  [TRANSFER_COMMAND.unpair]: (model, command) =>
    planRemoval(model, command.id, TRANSFER_DECISION.confirmed),
  [TRANSFER_COMMAND.markTransferOut]: planMarkTransferOut,
  [TRANSFER_COMMAND.unmarkTransferOut]: (model, command) =>
    planRemoval(model, command.id, TRANSFER_DECISION.markedOut),
};

/**
 * Pair two lines. Confirming a pair that was dismissed replaces the dismissal.
 * @param model - The model.
 * @param command - The confirm command.
 * @returns The plan, touching both lines' months, so the lock guard refuses a locked side (T1.11).
 */
function planConfirmPair(
  model: BudgetModel,
  command: CommandOf<typeof TRANSFER_COMMAND.confirmPair>,
): Planned<TransferFailureCode> {
  const checked = checkPair(model, command);
  if (!checked.ok) {
    return checked;
  }
  const dismissal = model.transfers.find((decision) => isDismissalOf(decision, command));
  const removed = dismissal === undefined ? [] : [removalOf(model, dismissal)];
  const { id, from, to } = command;
  return planned([
    ...removed,
    additionOf(model, { id, kind: TRANSFER_DECISION.confirmed, from, to }, removed.length),
  ]);
}

/**
 * Remember that two lines are not a transfer, so they are not suggested again.
 * @param model - The model.
 * @param command - The dismiss command.
 * @returns The plan.
 */
function planDismissPair(
  model: BudgetModel,
  command: CommandOf<typeof TRANSFER_COMMAND.dismissPair>,
): Planned<TransferFailureCode> {
  const checked = checkPair(model, command);
  if (!checked.ok) {
    return checked;
  }
  if (model.transfers.some((decision) => isDismissalOf(decision, command))) {
    return err({ code: TRANSFER_FAILURE.alreadyDismissed });
  }
  const { id, from, to } = command;
  return planned([additionOf(model, { id, kind: TRANSFER_DECISION.dismissed, from, to })]);
}

/**
 * Mark money out as a transfer whose destination is not tracked (T1.13), or is an investment (T1.6).
 * @param model - The model.
 * @param command - The mark command.
 * @returns The plan.
 */
function planMarkTransferOut(
  model: BudgetModel,
  command: CommandOf<typeof TRANSFER_COMMAND.markTransferOut>,
): Planned<TransferFailureCode> {
  const { id, from, destination } = command;
  const free = checkFree(model, id, [from]);
  if (!free.ok) {
    return free;
  }
  if (free.value.some(({ line }) => line.amount >= 0)) {
    return err({ code: TRANSFER_FAILURE.notMoneyOut });
  }
  return planned([additionOf(model, { id, kind: TRANSFER_DECISION.markedOut, from, destination })]);
}

/**
 * Take back a decision.
 * @param model - The model.
 * @param id - The decision.
 * @param kind - The kind it must be, so unpairing never unmarks.
 * @returns The plan.
 */
function planRemoval(
  model: BudgetModel,
  id: Id<'TransferDecision'>,
  kind: TransferDecision['kind'],
): Planned<TransferFailureCode> {
  const decision = model.transfers.find((held) => held.id === id && held.kind === kind);
  return decision === undefined
    ? err({ code: TRANSFER_FAILURE.unknownTransfer })
    : planned([removalOf(model, decision)]);
}

/**
 * Check that two lines can be one transfer: free, on two accounts, equal and opposite.
 * @param model - The model.
 * @param pair - The lines and the new decision's id.
 * @returns Success, or why not.
 */
function checkPair(model: BudgetModel, pair: PairCommandFields): Checked<null> {
  const free = checkFree(model, pair.id, [pair.from, pair.to]);
  if (!free.ok) {
    return free;
  }
  const [from, to] = free.value;
  if (from === undefined || to === undefined) {
    return err({ code: TRANSFER_FAILURE.unknownLine });
  }
  if (from.transaction.accountId === to.transaction.accountId) {
    return err({ code: TRANSFER_FAILURE.sameAccount });
  }
  return from.line.amount < 0 && from.line.amount + to.line.amount === 0
    ? ok(null)
    : err({ code: TRANSFER_FAILURE.notOpposite });
}

/**
 * Check that lines exist, are not confirmed fraud and are in no other transfer.
 * @param model - The model.
 * @param id - The new decision's id.
 * @param refs - The lines.
 * @returns The lines, or why not.
 */
function checkFree(
  model: BudgetModel,
  id: Id<'TransferDecision'>,
  refs: readonly LineRef[],
): Checked<readonly FoundLine[]> {
  if (model.transfers.some((decision) => decision.id === id)) {
    return err({ code: FAILURE.duplicateId });
  }
  const found = refs.flatMap((ref) => findLine(model, ref));
  if (found.length !== refs.length) {
    return err({ code: TRANSFER_FAILURE.unknownLine });
  }
  if (found.some(({ transaction }) => transaction.fraud !== null)) {
    return err({ code: TRANSFER_FAILURE.fraudLine });
  }
  const { isDecided } = transferAnswers(model);
  return refs.some(isDecided) ? err({ code: TRANSFER_FAILURE.alreadyDecided }) : ok(found);
}

/**
 * @param model - The model.
 * @param ref - A line.
 * @returns The line with its transaction, or nothing when the model has no such line.
 */
function findLine(model: BudgetModel, ref: LineRef): readonly FoundLine[] {
  const transaction = model.transactions.find((row) => row.id === ref.transactionId);
  const line = transaction?.lines[ref.line];
  return transaction === undefined || line === undefined ? [] : [{ transaction, line }];
}

/**
 * @param decision - A stored decision.
 * @param pair - Two lines.
 * @returns True when it dismissed those two.
 */
function isDismissalOf(
  decision: TransferDecision,
  pair: Pick<PairDecision, 'from' | 'to'>,
): decision is PairDecision {
  return (
    decision.kind === TRANSFER_DECISION.dismissed &&
    lineKey(decision.from) === lineKey(pair.from) &&
    lineKey(decision.to) === lineKey(pair.to)
  );
}

/** A change to one decision. */
type DecisionPart = Extract<
  ChangePart,
  { readonly kind: typeof HOUSEHOLD_CHANGE.transferDecision }
>;

/**
 * @param model - The model.
 * @param value - The new decision.
 * @param removed - How many decisions the same command removes first.
 * @returns The part that adds it at the end.
 */
function additionOf(model: BudgetModel, value: TransferDecision, removed = 0): DecisionPart {
  return {
    kind: HOUSEHOLD_CHANGE.transferDecision,
    ...monthsOf(model, value),
    before: null,
    after: { index: model.transfers.length - removed, value },
  };
}

/**
 * @param model - The model.
 * @param value - A decision it holds.
 * @returns The part that removes it.
 */
export function removalOf(model: BudgetModel, value: TransferDecision): DecisionPart {
  return {
    kind: HOUSEHOLD_CHANGE.transferDecision,
    ...monthsOf(model, value),
    before: { index: model.transfers.indexOf(value), value },
    after: null,
  };
}

/**
 * Find the months a decision belongs to. A line that a damaged file lost gives no month, and the
 * decision then belongs to the month of the side that is left.
 * @param model - The model.
 * @param decision - The decision.
 * @returns The part's months.
 */
function monthsOf(
  model: BudgetModel,
  decision: TransferDecision,
): Pick<DecisionPart, 'scope' | 'otherMonth'> {
  const refs =
    decision.kind === TRANSFER_DECISION.markedOut ? [decision.from] : [decision.from, decision.to];
  const [scope, otherMonth] = new Set(
    refs.flatMap((ref) => findLine(model, ref)).map((found) => yearMonthOf(found.transaction.date)),
  );
  return { scope: scope ?? GLOBAL_SCOPE, otherMonth: otherMonth ?? null };
}

/**
 * @param parts - The changes.
 * @returns The plan, touching every month they belong to.
 */
function planned(parts: readonly DecisionPart[]): Planned<TransferFailureCode> {
  return ok({ parts, touchedMonths: monthsTouched(parts) });
}

/**
 * @param parts - Changes of any kind.
 * @returns Every month they belong to, in order, for the lock guard.
 */
export function monthsTouched(parts: readonly ChangePart[]): readonly YearMonth[] {
  const months = parts
    .flatMap(partMonths)
    .filter((month): month is YearMonth => month !== GLOBAL_SCOPE);
  return [...new Set(months)].sort();
}
