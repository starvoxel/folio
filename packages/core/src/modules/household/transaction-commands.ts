// ------------------------------
// transaction-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands on transactions (confirming an import, dismissing a flag, fraud), with their refusal
 * codes and the functions that plan them.
 */

import type { BudgetModel } from '../../budget/model.js';
import { GLOBAL_SCOPE, PART_KIND, type ChangePart } from '../../commands/change-set.js';
import { FAILURE, type PlainFailureCode } from '../../commands/failure.js';
import type { Planned, Planners } from '../../commands/planner.js';
import type { Id } from '../../domain/id.js';
import { yearMonthOf } from '../../domain/local-date.js';
import { isArchived, type Account } from '../../shared/account.js';
import { OBSERVATION_SOURCE, type Observation } from '../../shared/observation.js';
import { err, ok, type Result } from '../../support/result.js';
import type { Transaction } from './transaction.js';
import { HOUSEHOLD_CHANGE } from './changes.js';
import {
  replacementParts,
  type PendingFailureCode,
  type PendingReplacement,
} from './pending-commands.js';
import { startingBalanceParts } from './starting-balance.js';
import { monthsTouched } from './transfer-commands.js';

/** The kinds of the transaction commands. */
export const TRANSACTION_COMMAND = {
  confirmImport: 'confirmImport',
  dismissSuspicious: 'dismissSuspicious',
  confirmFraud: 'confirmFraud',
} as const;

/** Why only a transaction command can be refused. */
export const TRANSACTION_FAILURE = {
  unknownTransaction: 'unknownTransaction',
  notSuspicious: 'notSuspicious',
  alreadyFraud: 'alreadyFraud',
  noteEmpty: 'noteEmpty',
} as const;

/** One of the values of `TRANSACTION_FAILURE`. */
export type TransactionFailureCode = (typeof TRANSACTION_FAILURE)[keyof typeof TRANSACTION_FAILURE];

/** The commands on transactions. */
export type TransactionCommand =
  | {
      /** Built from an `ImportDraft` by `confirmImportCommand`, so it adds what the preview showed. */
      readonly kind: typeof TRANSACTION_COMMAND.confirmImport;
      readonly accountId: Id<'Account'>;
      /** The provider profile that read the file; the account keeps it (I1.6). */
      readonly providerId: string;
      readonly transactions: readonly Transaction[];
      /** The rows that take the place of pending transactions (I1.26). */
      readonly replacements: readonly PendingReplacement[];
      /** The file's balance column as imported observations of the account (I1.17). */
      readonly knownBalances: readonly Observation[];
    }
  | { readonly kind: typeof TRANSACTION_COMMAND.dismissSuspicious; readonly id: Id<'Transaction'> }
  | {
      readonly kind: typeof TRANSACTION_COMMAND.confirmFraud;
      readonly id: Id<'Transaction'>;
      /** Required (I1.22); kept in the file only, never in a log or the audit log. */
      readonly note: string;
    };

/** The function that plans each transaction command. */
export const TRANSACTION_PLANNERS: Planners<
  TransactionCommand,
  TransactionFailureCode | PendingFailureCode
> = {
  [TRANSACTION_COMMAND.confirmImport]: planConfirmImport,
  [TRANSACTION_COMMAND.dismissSuspicious]: planDismissSuspicious,
  [TRANSACTION_COMMAND.confirmFraud]: planConfirmFraud,
};

/**
 * Add an import's transactions and known balances and replace the pending ones it settles, each
 * part tagged with its month (AD-5), so undo after a month closes removes only the open months'
 * records (I1.15). A known balance is not added twice. The account keeps the file's provider.
 * @param model - The model.
 * @param command - The confirm command.
 * @returns The plan; the lock guard then refuses it if any record falls in a locked month.
 */
function planConfirmImport(
  model: BudgetModel,
  command: Extract<TransactionCommand, { kind: typeof TRANSACTION_COMMAND.confirmImport }>,
): Planned<TransactionFailureCode | PendingFailureCode> {
  const account = model.accounts.find((candidate) => candidate.id === command.accountId);
  const belongs =
    command.transactions.every((row) => row.accountId === command.accountId) &&
    command.knownBalances.every((balance) => balance.subject === command.accountId);
  if (account === undefined || !belongs) {
    return err({ code: FAILURE.unknownAccount });
  }
  if (isArchived(account)) {
    return err({ code: FAILURE.accountArchived });
  }
  const balances = command.knownBalances.filter(
    (balance) => !model.observations.some((known) => sameImportedBalance(known, balance)),
  );
  const newIds = [...command.transactions, ...balances].map((record) => record.id);
  const takenIds = new Set<string>([
    ...model.transactions.map((row) => row.id),
    ...model.observations.map((observation) => observation.id),
  ]);
  if (new Set(newIds).size !== newIds.length || newIds.some((id) => takenIds.has(id))) {
    return err({ code: FAILURE.duplicateId });
  }
  const replaced = replacementParts(model, account.id, command.replacements);
  if (!replaced.ok) {
    return replaced;
  }
  const parts: ChangePart[] = [
    ...replaced.value,
    ...command.transactions.map((value, offset): ChangePart => ({
      kind: HOUSEHOLD_CHANGE.transaction,
      scope: yearMonthOf(value.date),
      before: null,
      after: { index: model.transactions.length + offset, value },
    })),
    ...balances.map((value, offset): ChangePart => ({
      kind: PART_KIND.observation,
      scope: yearMonthOf(value.date),
      before: null,
      after: { index: model.observations.length + offset, value },
    })),
    ...accountParts(model, account, command),
  ];
  return ok({ parts, touchedMonths: monthsTouched(parts) });
}

/**
 * What an import changes on its account: the provider and the account's place among the imports, for
 * the next file's suggestion (I1.6), and the date of a starting balance that has none (S1.5).
 * @param model - The model.
 * @param account - The account.
 * @param command - The confirm command.
 * @returns The parts.
 */
function accountParts(
  model: BudgetModel,
  account: Account,
  command: Extract<TransactionCommand, { kind: typeof TRANSACTION_COMMAND.confirmImport }>,
): readonly ChangePart[] {
  const parts: ChangePart[] = [];
  const settingsIndex = model.householdAccounts.findIndex(
    (candidate) => candidate.id === account.id,
  );
  const settings = model.householdAccounts[settingsIndex];
  if (settings !== undefined) {
    const imports = model.householdAccounts.map((candidate) => candidate.importOrder ?? 0);
    const importOrder = Math.max(...imports) + 1;
    parts.push({
      kind: HOUSEHOLD_CHANGE.householdAccount,
      scope: GLOBAL_SCOPE,
      before: { index: settingsIndex, value: settings },
      after: {
        index: settingsIndex,
        value: { ...settings, provider: command.providerId, importOrder },
      },
    });
  }
  const posted = [...command.transactions, ...command.replacements].filter((row) => !row.pending);
  return [
    ...parts,
    ...startingBalanceParts(
      model,
      account.id,
      posted.map((row) => row.date),
    ),
  ];
}

/**
 * Dismiss a transaction's suspicious flag (I1.22), so it does not reach the review queue (I1.23).
 * @param model - The model.
 * @param command - The dismiss command.
 * @returns The plan.
 */
function planDismissSuspicious(
  model: BudgetModel,
  command: Extract<TransactionCommand, { kind: typeof TRANSACTION_COMMAND.dismissSuspicious }>,
): Planned<TransactionFailureCode> {
  return editTransaction<TransactionFailureCode>(model, command.id, (before) =>
    before.suspicious === null || before.suspicious.dismissed
      ? err({ code: TRANSACTION_FAILURE.notSuspicious })
      : ok({ ...before, suspicious: { ...before.suspicious, dismissed: true } }),
  );
}

/**
 * Mark a transaction as confirmed fraud with the person's note (I1.22). In a locked month the lock
 * guard refuses it, so it is marked only through the guarded reopen.
 * @param model - The model.
 * @param command - The fraud command.
 * @returns The plan.
 */
function planConfirmFraud(
  model: BudgetModel,
  command: Extract<TransactionCommand, { kind: typeof TRANSACTION_COMMAND.confirmFraud }>,
): Planned<TransactionFailureCode> {
  const note = command.note.trim();
  return editTransaction<TransactionFailureCode>(model, command.id, (before) => {
    if (before.fraud !== null) {
      return err({ code: TRANSACTION_FAILURE.alreadyFraud });
    }
    return note === ''
      ? err({ code: TRANSACTION_FAILURE.noteEmpty })
      : ok({ ...before, fraud: { note } });
  });
}

/**
 * Plan an edit to one transaction, in its month. The household's other transaction commands use it.
 * @param model - The model.
 * @param id - The transaction.
 * @param edit - Gives the edited transaction, or a refusal.
 * @returns The plan.
 */
export function editTransaction<Code extends string = never>(
  model: BudgetModel,
  id: Transaction['id'],
  edit: (
    before: Transaction,
  ) => Result<Transaction, { readonly code: PlainFailureCode } | { readonly code: Code }>,
): Planned<TransactionFailureCode | Code> {
  const index = model.transactions.findIndex((transaction) => transaction.id === id);
  const before = model.transactions[index];
  if (before === undefined) {
    return err({ code: TRANSACTION_FAILURE.unknownTransaction });
  }
  const after = edit(before);
  if (!after.ok) {
    return after;
  }
  const month = yearMonthOf(before.date);
  return ok({
    parts: [
      {
        kind: HOUSEHOLD_CHANGE.transaction,
        scope: month,
        before: { index, value: before },
        after: { index, value: after.value },
      },
    ],
    touchedMonths: [month],
  });
}

/**
 * @param known - An observation already in the model.
 * @param balance - A known balance about to be added.
 * @returns True when the file already gave this balance.
 */
function sameImportedBalance(known: Observation, balance: Observation): boolean {
  return (
    known.source === OBSERVATION_SOURCE.imported &&
    known.subject === balance.subject &&
    known.date === balance.date &&
    known.value === balance.value
  );
}
