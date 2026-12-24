// ------------------------------
// account-view.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * What the Accounts page and the account detail view show, and the commands their buttons send,
 * as pure functions over the model so the screens stay thin.
 */

import {
  accountDetail,
  BALANCE_KIND,
  COMMAND_KIND,
  enteredBalance,
  err,
  isArchived,
  moneyToDecimalString,
  ok,
  parseMoney,
  type Account,
  type AccountActivity,
  type AccountDetail,
  type BudgetModel,
  type Command,
  type Id,
  type LocalDate,
  type Result,
} from '@folio/core';

import type { AccountFact } from '../module-host/ui-module-host.js';
import { UI_REGISTRY } from '../ui-startup.js';

/** What a button on the detail view can do to an account. */
export const ACCOUNT_ACTION = {
  archive: 'archive',
  unarchive: 'unarchive',
  delete: 'delete',
} as const;

/** One of the account actions. */
export type AccountAction = (typeof ACCOUNT_ACTION)[keyof typeof ACCOUNT_ACTION];

/** Whether an action hides or removes the account, so the view keeps it out of easy reach. */
export const ACTION_IS_RISKY: Readonly<Record<AccountAction, boolean>> = {
  [ACCOUNT_ACTION.archive]: true,
  [ACCOUNT_ACTION.unarchive]: false,
  [ACCOUNT_ACTION.delete]: true,
};

/** A module's fact about one account, written out. */
export interface ShownFact extends Omit<AccountFact, 'valueOf'> {
  readonly value: string;
}

/** One account as a row of the list, or as the detail view. */
export interface AccountSummary {
  readonly account: Account;
  readonly detail: AccountDetail;
  /** What the modules show about it, in registration order. */
  readonly facts: readonly ShownFact[];
}

/** The Accounts page's two lists (S1.14): archived accounts go in their own, collapsed one. */
export interface AccountLists {
  readonly active: readonly AccountSummary[];
  readonly archived: readonly AccountSummary[];
}

/** The detail view of one account (S1.17, S1.22). */
export interface AccountView extends AccountSummary {
  /** The buttons it offers: only Unarchive while archived (S1.22). */
  readonly actions: readonly AccountAction[];
  /**
   * True when no balance is known and there are no transactions, so the balance typed is the
   * starting balance (S1.18). Once import lands, a balance for an account with history is a
   * confirmed figure, which the close flow records.
   */
  readonly canEnterBalance: boolean;
  /**
   * The starting balance as the person typed it, while it can still be corrected: until the first
   * import dates it (S1.5), and never on an archived account or one with transactions. Null
   * otherwise.
   */
  readonly correctableStartingBalance: string | null;
}

/** Why a typed balance was refused. */
export const BALANCE_INPUT_FAILURE = {
  empty: 'empty',
  invalid: 'invalid',
} as const;

/** One reason a typed balance was refused. */
export type BalanceInputFailure =
  (typeof BALANCE_INPUT_FAILURE)[keyof typeof BALANCE_INPUT_FAILURE];

const NO_ACTIVITY: AccountActivity = { knownBalances: [], transactions: [] };

/**
 * Read an account's known balances and transactions. The transactions part and the imported
 * balances arrive with CSV import, which fills this in; until then every account has none.
 * @param _model - The model the activity will be read from.
 * @param _accountId - The account.
 * @returns The account's activity.
 */
export function activityOf(_model: BudgetModel, _accountId: Id<'Account'>): AccountActivity {
  return NO_ACTIVITY;
}

/**
 * @param model - The model.
 * @param account - One of its accounts.
 * @param activity - The account's activity.
 * @returns The account with what the list and the detail view show about it.
 */
function summarise(
  model: BudgetModel,
  account: Account,
  activity: AccountActivity,
): AccountSummary {
  const household = model.householdAccounts.find((settings) => settings.id === account.id) ?? null;
  return {
    account,
    detail: accountDetail(account, household, activity),
    facts: UI_REGISTRY.accountFacts.map(({ valueOf, ...fact }) => ({
      ...fact,
      value: valueOf(model, account.id),
    })),
  };
}

/**
 * Split the accounts into the main list and the archived list (S1.14), each in model order.
 * @param model - The model.
 * @returns Both lists.
 */
export function accountLists(model: BudgetModel): AccountLists {
  const summaries = model.accounts.map((account) =>
    summarise(model, account, activityOf(model, account.id)),
  );
  return {
    active: summaries.filter((summary) => !summary.detail.archived),
    archived: summaries.filter((summary) => summary.detail.archived),
  };
}

/**
 * Describe one account for its detail view. An account with transactions offers Archive but never
 * Delete (S1.13); an archived one offers only Unarchive (S1.22).
 * @param model - The model.
 * @param accountId - The account.
 * @param activity - The account's activity; read from the model when omitted.
 * @returns The view, or null when the model has no such account, as after a delete.
 */
export function accountView(
  model: BudgetModel,
  accountId: Id<'Account'>,
  activity: AccountActivity = activityOf(model, accountId),
): AccountView | null {
  const account = model.accounts.find((candidate) => candidate.id === accountId);
  if (account === undefined) {
    return null;
  }
  const summary = summarise(model, account, activity);
  const hasTransactions = activity.transactions.length > 0;
  const actions: readonly AccountAction[] = isArchived(account)
    ? [ACCOUNT_ACTION.unarchive]
    : hasTransactions
      ? [ACCOUNT_ACTION.archive]
      : [ACCOUNT_ACTION.archive, ACCOUNT_ACTION.delete];
  const editable = !summary.detail.archived && !hasTransactions;
  const starting = account.startingBalance;
  return {
    ...summary,
    actions,
    canEnterBalance: editable && summary.detail.balance.kind === BALANCE_KIND.unknown,
    correctableStartingBalance:
      editable && starting !== null && starting.on === null
        ? moneyToDecimalString(enteredBalance(account.type, starting.amount))
        : null,
  };
}

const ACTION_COMMAND: Readonly<
  Record<AccountAction, (accountId: Id<'Account'>, today: LocalDate) => Command>
> = {
  [ACCOUNT_ACTION.archive]: (accountId, today) => ({
    kind: COMMAND_KIND.archiveAccount,
    id: accountId,
    on: today,
  }),
  [ACCOUNT_ACTION.unarchive]: (accountId, today) => ({
    kind: COMMAND_KIND.unarchiveAccount,
    id: accountId,
    on: today,
  }),
  [ACCOUNT_ACTION.delete]: (accountId) => ({ kind: COMMAND_KIND.deleteAccount, id: accountId }),
};

/**
 * Make the command a detail-view button sends. Archiving and unarchiving take effect today.
 * @param action - The button.
 * @param accountId - The account.
 * @param today - Today's date.
 * @returns The command.
 */
export function actionCommand(
  action: AccountAction,
  accountId: Id<'Account'>,
  today: LocalDate,
): Command {
  return ACTION_COMMAND[action](accountId, today);
}

/**
 * Turn a typed balance into the command that records it. With no transactions yet, the balance
 * entered is the starting balance, dated at the first import (S1.5); the command applies the sign
 * of an amount owed.
 * @param accountId - The account.
 * @param text - What the person typed.
 * @returns The command, or why the text was refused.
 */
export function enterBalanceCommand(
  accountId: Id<'Account'>,
  text: string,
): Result<Command, BalanceInputFailure> {
  const trimmed = text.trim();
  if (trimmed === '') {
    return err(BALANCE_INPUT_FAILURE.empty);
  }
  const parsed = parseMoney(trimmed);
  return parsed.ok
    ? ok({ kind: COMMAND_KIND.setStartingBalance, id: accountId, entered: parsed.value })
    : err(BALANCE_INPUT_FAILURE.invalid);
}
