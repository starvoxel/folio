// ------------------------------
// pending-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands that settle a pending transaction that never posted (I1.27), and the changes an
 * import makes when it replaces pending transactions with their later version (I1.26), records that
 * the bank still lists them, or clears them (I1.28).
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
import {
  isUncategorized,
  lineByRule,
  type LineRef,
  type RuleMatch,
  type SourceFingerprint,
  type SuspiciousFlag,
  type Transaction,
  type TransactionLine,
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
  readonly merchantCategory: string | null;
  readonly amount: Money;
  readonly source: SourceFingerprint;
  /** True when the newer file still has it as pending. */
  readonly pending: boolean;
  /** The checks the row tripped; read only when the amount or merchant changed. */
  readonly suspicious: readonly SuspiciousCode[];
  /** The rule that fits the row; used only when the pending transaction has no category. */
  readonly category: RuleMatch | null;
}

/** What an import does with the account's pending transactions. */
export interface PendingSettlement {
  /** The day of the import. */
  readonly importedOn: LocalDate;
  /** The rows that take the place of pending transactions (I1.26). */
  readonly replacements: readonly PendingReplacement[];
  /** Those the file still lists unchanged. */
  readonly relisted: readonly Id<'Transaction'>[];
  /** Those the file no longer has, removed with every transfer decision that names them (I1.28). */
  readonly cleared: readonly Id<'Transaction'>[];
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
    transactionPart(before, { ...before.value, pending: false, pendingSeenOn: null }),
    ...startingBalanceParts(model, accountId, [date]),
  ];
  return ok({ parts, touchedMonths: monthsTouched(parts) });
}

/**
 * Work out what an import changes on the account's pending transactions: each one, and every
 * transfer decision that no longer fits. Removals come last and from the end, so undo puts each back
 * at its own place.
 * @param model - The model.
 * @param accountId - The account of the import.
 * @param settlement - What the import does with them.
 * @returns The changes, or the refusal when one is not a pending transaction of the account or is
 *   named twice.
 */
export function settlingParts(
  model: BudgetModel,
  accountId: Id<'Account'>,
  settlement: PendingSettlement,
): Result<readonly ChangePart[], { readonly code: PendingFailureCode }> {
  const { importedOn, replacements, relisted, cleared } = settlement;
  const steps = [
    ...replacements.map((row) => ({
      id: row.id,
      settle: (held: Transaction): Transaction | null => laterVersion(held, row, importedOn),
    })),
    ...relisted.map((id) => ({
      id,
      settle: (held: Transaction): Transaction | null => ({ ...held, pendingSeenOn: importedOn }),
    })),
    ...cleared.map((id) => ({ id, settle: (): Transaction | null => null })),
  ];
  const settled = new Map<Id<'Transaction'>, Transaction | null>();
  const parts: PartOf<typeof HOUSEHOLD_CHANGE.transaction>[] = [];
  for (const { id, settle } of steps) {
    const before = findPending(model, id);
    if (before?.value.accountId !== accountId || settled.has(id)) {
      return err({ code: PENDING_FAILURE.notPending });
    }
    const after = settle(before.value);
    settled.set(id, after);
    parts.push(transactionPart(before, after));
  }
  const all = new Map(
    model.transactions.map((held) => {
      const after = settled.get(held.id);
      return [held.id, after === undefined ? held : after];
    }),
  );
  const touches = (decision: TransferDecision): boolean =>
    refsOf(decision).some(({ transactionId }) => settled.has(transactionId));
  const removed = parts
    .filter((part) => part.after === null)
    .sort((a, b) => (b.before?.index ?? 0) - (a.before?.index ?? 0));
  return ok([
    ...removals(model, (decision) => touches(decision) && !stillFits(decision, all)),
    ...parts.filter((part) => part.after !== null),
    ...removed,
  ]);
}

/**
 * Make the later version of a pending transaction: what the bank says now, and what the person
 * decided before.
 * @param before - The pending transaction.
 * @param row - The row that replaces it.
 * @param importedOn - The day of the import.
 * @returns The transaction, with the same id.
 */
function laterVersion(
  before: Transaction,
  row: PendingReplacement,
  importedOn: LocalDate,
): Transaction {
  const { date, description, merchantCategory, amount, source, pending } = row;
  const isSame = amount === before.amount && description === before.description;
  return {
    ...before,
    date,
    description,
    merchantCategory,
    amount,
    source,
    pending,
    pendingSeenOn: pending ? importedOn : null,
    lines: isUncategorized(before) ? [lineByRule(amount, row.category)] : linesFor(before, amount),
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
 * @param transactions - The transactions as they will be, by id; null for one that is removed.
 * @returns True when its lines exist and, for a confirmed pair, still cancel out.
 */
function stillFits(
  decision: TransferDecision,
  transactions: ReadonlyMap<Id<'Transaction'>, Transaction | null>,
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
