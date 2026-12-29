// ------------------------------
// pending-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands that settle a pending transaction that never posted (I1.27), and the changes an
 * import makes when it replaces a pending transaction with its later version (I1.26).
 */

import type { BudgetModel } from '../../budget/model.js';
import type { ChangePart, PartOf } from '../../commands/change-set.js';
import type { Planned, Planners } from '../../commands/planner.js';
import type { Id } from '../../domain/id.js';
import { yearMonthOf, type LocalDate } from '../../domain/local-date.js';
import { addMoney, subtractMoney, type Money } from '../../domain/money.js';
import { err, ok, type Result } from '../../support/result.js';
import { HOUSEHOLD_CHANGE } from './changes.js';
import type { SuspiciousCode } from './import/suspicious-checks.js';
import type {
  LineRef,
  SourceFingerprint,
  SuspiciousFlag,
  Transaction,
  TransactionLine,
} from './transaction.js';
import { startingBalanceParts } from './starting-balance.js';
import { monthsTouched, removalOf } from './transfer-commands.js';
import { TRANSFER_DECISION, type TransferDecision } from './transfer-decision.js';

/** The kinds of the pending commands. */
export const PENDING_COMMAND = {
  removePending: 'removePending',
  keepPending: 'keepPending',
} as const;

/** Why only a command about pending transactions can be refused. */
export const PENDING_FAILURE = { notPending: 'notPending' } as const;

/** One of the values of `PENDING_FAILURE`. */
export type PendingFailureCode = (typeof PENDING_FAILURE)[keyof typeof PENDING_FAILURE];

/** The commands on pending transactions. */
export type PendingCommand =
  | {
      /** Removes a purchase that never happened, with every transfer decision that names it. */
      readonly kind: typeof PENDING_COMMAND.removePending;
      readonly id: Id<'Transaction'>;
    }
  | {
      /** Keeps it as an ordinary transaction. */
      readonly kind: typeof PENDING_COMMAND.keepPending;
      readonly id: Id<'Transaction'>;
    };

/** A row of a file that takes the place of a pending transaction. */
export interface PendingReplacement {
  /** The pending transaction. */
  readonly id: Id<'Transaction'>;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
  readonly source: SourceFingerprint;
  /** True when the newer file still has it as pending. */
  readonly pending: boolean;
  /** The checks the row tripped; read only when the amount or merchant changed. */
  readonly suspicious: readonly SuspiciousCode[];
}

/** The function that plans each pending command. */
export const PENDING_PLANNERS: Planners<PendingCommand, PendingFailureCode> = {
  [PENDING_COMMAND.removePending]: planRemovePending,
  [PENDING_COMMAND.keepPending]: planKeepPending,
};

/**
 * @param model - The model.
 * @param id - A transaction.
 * @returns It with its place, or null when it is not a pending transaction of the model.
 */
function findPending(
  model: BudgetModel,
  id: Id<'Transaction'>,
): { readonly index: number; readonly value: Transaction } | null {
  const index = model.transactions.findIndex((transaction) => transaction.id === id);
  const value = model.transactions[index];
  return value?.pending === true ? { index, value } : null;
}

/**
 * @param model - The model.
 * @param command - The remove command.
 * @returns The plan. It touches the months of any transfer it breaks, so a closed one refuses it.
 */
function planRemovePending(
  model: BudgetModel,
  command: PendingCommand,
): Planned<PendingFailureCode> {
  const before = findPending(model, command.id);
  if (before === null) {
    return err({ code: PENDING_FAILURE.notPending });
  }
  const parts: readonly ChangePart[] = [
    ...removals(model, (decision) =>
      refsOf(decision).some(({ transactionId }) => transactionId === command.id),
    ),
    transactionPart(before, null),
  ];
  return ok({ parts, touchedMonths: monthsTouched(parts) });
}

/**
 * @param model - The model.
 * @param command - The keep command.
 * @returns The plan.
 */
function planKeepPending(model: BudgetModel, command: PendingCommand): Planned<PendingFailureCode> {
  const before = findPending(model, command.id);
  if (before === null) {
    return err({ code: PENDING_FAILURE.notPending });
  }
  const { accountId, date } = before.value;
  const parts = [
    transactionPart(before, { ...before.value, pending: false }),
    ...startingBalanceParts(model, accountId, [date]),
  ];
  return ok({ parts, touchedMonths: monthsTouched(parts) });
}

/**
 * Work out what replacing pending transactions changes: each one, and every transfer decision its
 * new amount no longer fits.
 * @param model - The model.
 * @param accountId - The account of the import.
 * @param replacements - The rows that replace them.
 * @returns The changes, or the refusal when one is not a pending transaction of the account or is
 *   replaced twice.
 */
export function replacementParts(
  model: BudgetModel,
  accountId: Id<'Account'>,
  replacements: readonly PendingReplacement[],
): Result<readonly ChangePart[], { readonly code: PendingFailureCode }> {
  const changed = new Map<Id<'Transaction'>, Transaction>();
  const parts: ChangePart[] = [];
  for (const replacement of replacements) {
    const before = findPending(model, replacement.id);
    if (before?.value.accountId !== accountId || changed.has(replacement.id)) {
      return err({ code: PENDING_FAILURE.notPending });
    }
    const after = laterVersion(before.value, replacement);
    changed.set(after.id, after);
    parts.push(transactionPart(before, after));
  }
  const all = new Map(model.transactions.map((held) => [held.id, changed.get(held.id) ?? held]));
  const touches = (decision: TransferDecision): boolean =>
    refsOf(decision).some(({ transactionId }) => changed.has(transactionId));
  return ok([
    ...removals(model, (decision) => touches(decision) && !stillFits(decision, all)),
    ...parts,
  ]);
}

/**
 * Make the later version of a pending transaction: what the bank says now, and what the person
 * decided before.
 * @param before - The pending transaction.
 * @param row - The row that replaces it.
 * @returns The transaction, with the same id.
 */
function laterVersion(before: Transaction, row: PendingReplacement): Transaction {
  const { date, description, amount, source, pending } = row;
  const isSame = amount === before.amount && description === before.description;
  return {
    ...before,
    date,
    description,
    amount,
    source,
    pending,
    lines: linesFor(before, amount),
    suspicious: isSame ? before.suspicious : flagFor(before.suspicious, row.suspicious),
  };
}

/**
 * Fit a transaction's lines to a new amount: the largest line takes the difference. When that would
 * empty it or turn it the other way, the split no longer means anything and one line stays.
 * @param before - The transaction.
 * @param amount - The new amount.
 * @returns Lines that sum to it.
 */
function linesFor(before: Transaction, amount: Money): readonly TransactionLine[] {
  const { lines } = before;
  const largest = lines.reduce((best, line) =>
    Math.abs(line.amount) > Math.abs(best.amount) ? line : best,
  );
  const adjusted = addMoney(largest.amount, subtractMoney(amount, before.amount));
  return lines.length > 1 && Math.sign(adjusted) === Math.sign(largest.amount)
    ? lines.map((line) => (line === largest ? { ...line, amount: adjusted } : line))
    : [{ ...largest, amount }];
}

/**
 * @param before - The flag the person may have dismissed.
 * @param codes - The checks the new version tripped.
 * @returns The new flag, dismissed still when every reason was dismissed before.
 */
function flagFor(
  before: SuspiciousFlag | null,
  codes: readonly SuspiciousCode[],
): SuspiciousFlag | null {
  return codes.length === 0
    ? null
    : {
        codes,
        dismissed: before?.dismissed === true && codes.every((code) => before.codes.includes(code)),
      };
}

/**
 * @param decision - A decision about a transfer.
 * @returns The lines it names.
 */
function refsOf(decision: TransferDecision): readonly LineRef[] {
  return decision.kind === TRANSFER_DECISION.markedOut
    ? [decision.from]
    : [decision.from, decision.to];
}

/**
 * @param decision - A decision about a transfer.
 * @param transactions - The transactions as they will be, by id.
 * @returns True when its lines exist and, for a confirmed pair, still cancel out.
 */
function stillFits(
  decision: TransferDecision,
  transactions: ReadonlyMap<Id<'Transaction'>, Transaction>,
): boolean {
  const lines = refsOf(decision).map((ref) => transactions.get(ref.transactionId)?.lines[ref.line]);
  return (
    lines.every((line) => line !== undefined) &&
    (decision.kind !== TRANSFER_DECISION.confirmed ||
      lines.reduce((total, line) => total + line.amount, 0) === 0)
  );
}

/**
 * @param model - The model.
 * @param isRemoved - Picks the decisions to remove.
 * @returns The parts that remove them, last first, so undo puts each back at its own place.
 */
function removals(
  model: BudgetModel,
  isRemoved: (decision: TransferDecision) => boolean,
): readonly ChangePart[] {
  return model.transfers
    .filter(isRemoved)
    .map((decision) => removalOf(model, decision))
    .reverse();
}

/**
 * @param before - The transaction and its place.
 * @param before.index - Its place.
 * @param before.value - The transaction.
 * @param after - What it becomes, or null to remove it.
 * @returns The change, in both months when its date moves to another one.
 */
function transactionPart(
  before: { readonly index: number; readonly value: Transaction },
  after: Transaction | null,
): PartOf<typeof HOUSEHOLD_CHANGE.transaction> {
  const scope = yearMonthOf(before.value.date);
  const month = after === null ? scope : yearMonthOf(after.date);
  return {
    kind: HOUSEHOLD_CHANGE.transaction,
    scope,
    otherMonth: month === scope ? null : month,
    before,
    after: after === null ? null : { index: before.index, value: after },
  };
}
