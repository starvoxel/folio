// ------------------------------
// transaction-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Plans for the household's transaction commands: confirming an import, dismissing a flag, fraud. */

import type { BudgetModel } from '../../budget/model.js';
import { PART_KIND, type ChangePart, type ChangeSet } from '../../commands/change-set.js';
import {
  FAILURE,
  type COMMAND_KIND,
  type Command,
  type CommandFailure,
} from '../../commands/command.js';
import { yearMonthOf, type YearMonth } from '../../domain/local-date.js';
import { isArchived } from '../../shared/account.js';
import { OBSERVATION_SOURCE, type Observation } from '../../shared/observation.js';
import { err, ok, type Result } from '../../support/result.js';
import type { Transaction } from './transaction.js';

type Planned = Result<ChangeSet, CommandFailure>;

/**
 * Add an import's transactions and known balances, each part tagged with its month (AD-5), so
 * undo after a month closes removes only the open months' records (I1.15). A known balance the
 * file already gave, same day and value, is not added twice.
 * @param model - The model.
 * @param command - The confirm command.
 * @returns The plan; the lock guard then refuses it if any record falls in a locked month.
 */
export function planConfirmImport(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.confirmImport }>,
): Planned {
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
  const parts: ChangePart[] = [
    ...command.transactions.map((value, offset): ChangePart => ({
      kind: PART_KIND.transaction,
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
  ];
  const months = [...command.transactions, ...balances].map((record) => yearMonthOf(record.date));
  return ok({ parts, touchedMonths: [...new Set<YearMonth>(months)].sort() });
}

/**
 * Dismiss a transaction's suspicious flag (I1.22), so it does not reach the review queue (I1.23).
 * @param model - The model.
 * @param command - The dismiss command.
 * @returns The plan.
 */
export function planDismissSuspicious(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.dismissSuspicious }>,
): Planned {
  return editTransaction(model, command.id, (before) =>
    before.suspicious === null || before.suspicious.dismissed
      ? err({ code: FAILURE.notSuspicious })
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
export function planConfirmFraud(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.confirmFraud }>,
): Planned {
  const note = command.note.trim();
  return editTransaction(model, command.id, (before) => {
    if (before.fraud !== null) {
      return err({ code: FAILURE.alreadyFraud });
    }
    return note === '' ? err({ code: FAILURE.noteEmpty }) : ok({ ...before, fraud: { note } });
  });
}

/**
 * Plan an edit to one transaction, in its month.
 * @param model - The model.
 * @param id - The transaction.
 * @param edit - Gives the edited transaction, or a refusal.
 * @returns The plan.
 */
function editTransaction(
  model: BudgetModel,
  id: Transaction['id'],
  edit: (before: Transaction) => Result<Transaction, CommandFailure>,
): Planned {
  const index = model.transactions.findIndex((transaction) => transaction.id === id);
  const before = model.transactions[index];
  if (before === undefined) {
    return err({ code: FAILURE.unknownTransaction });
  }
  const after = edit(before);
  if (!after.ok) {
    return after;
  }
  const month = yearMonthOf(before.date);
  return ok({
    parts: [
      {
        kind: PART_KIND.transaction,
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
