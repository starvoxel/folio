// ------------------------------
// accounts-messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text the Accounts page and the account detail view show, so wording changes in one place. */

import { FAILURE, type CommandFailure, type TransferTreatment } from '@folio/core';

import {
  ACCOUNT_ACTION,
  BALANCE_INPUT_FAILURE,
  type AccountAction,
  type BalanceInputFailure,
} from './account-view.js';

/** Every fixed text of the Accounts page and the detail view. */
export const ACCOUNTS_TEXT = {
  noBudget: 'No budget is open. Choose New from the menu to make one.',
  listTitle: 'Your accounts',
  listLabel: 'Accounts',
  empty: 'No accounts yet. Add one to start tracking it.',
  addAccount: 'Add account',
  addTitle: 'Add an account',
  archivedTitle: (count: number): string => `Archived (${String(count)})`,
  archivedLabel: 'Archived accounts',
  open: (name: string): string => `Open ${name}`,
  columnName: 'Account',
  columnType: 'Type',
  columnProvider: 'Provider',
  columnDataThrough: 'Data through',
  columnAnalysis: 'Month-end analysis',
  columnTreatment: 'Money moved in counts as',
  noProvider: 'None',
  notTracked: 'Not tracked',
  noData: 'No data yet',
  included: 'Included',
  excluded: 'Excluded',
  back: 'Back to accounts',
  status: (state: string): string => `Status: ${state}`,
  statusArchived: 'Archived',
  statusActive: 'Active',
  archivedNote: 'Archived accounts are read-only. Unarchive this account to make changes.',
  manageTitle: 'Manage account',
  analysisTitle: 'Analysis settings',
  manageNote: 'Archiving hides the account from pickers and month-end checks. Deleting removes it.',
  balance: 'Current balance',
  amountOwed: 'Amount owed',
  balanceUnknown: 'No balance known yet',
  balanceAsOf: (amount: string, date: string): string => `${amount} as of ${date}`,
  balanceStarting: (amount: string): string => `${amount} (starting balance)`,
  enterBalance: 'Enter the balance',
  enterBalanceHint: 'What the account holds now, such as 1250.50. For a credit card, what you owe.',
  saveBalance: 'Save balance',
  changeBalance: 'Change starting balance',
  correctBalance: 'Starting balance',
  correctBalanceHint:
    'Such as 1250.50. For a credit card, what you owed. It can be changed until your first import.',
  transactionsTitle: 'Transactions',
  importCsv: 'Import CSV files',
  transactionsEmpty: 'No transactions yet. Import a CSV file to add them.',
  transactionsImported: (count: number): string =>
    `Transactions in this account: ${String(count)}. A list of them is not available yet.`,
  deleteTitle: 'Delete this account?',
  deleteMessage: 'The account and its settings are removed. It has no transactions.',
  deleteConfirm: 'Delete',
  cancel: 'Cancel',
} as const;

/** The label of each button on the detail view. */
export const ACTION_LABEL: Readonly<Record<AccountAction, string>> = {
  [ACCOUNT_ACTION.archive]: 'Archive',
  [ACCOUNT_ACTION.unarchive]: 'Unarchive',
  [ACCOUNT_ACTION.delete]: 'Delete',
};

/** How money moved into an account counts, as the list and detail view say it. */
export const TREATMENT_LABEL: Readonly<Record<TransferTreatment, string>> = {
  notApplicable: 'Paired automatically',
  savings: 'Savings',
  spending: 'Spending',
};

/** The message for each reason a typed balance was refused. */
export const BALANCE_FAILURE_TEXT: Readonly<Record<BalanceInputFailure, string>> = {
  [BALANCE_INPUT_FAILURE.empty]: 'Enter an amount.',
  [BALANCE_INPUT_FAILURE.invalid]: 'Enter the balance as a number, such as 1250.50.',
};

const COMMAND_FAILURE_TEXT: Readonly<Partial<Record<CommandFailure['code'], string>>> = {
  [FAILURE.monthLocked]: 'A closed month would change. Reopen it first.',
  [FAILURE.hasTransactions]: 'This account has transactions, so it can only be archived.',
  [FAILURE.referencedByModule]:
    'Another part of this budget still uses this account, so it can only be archived.',
};

/**
 * Say why a change to an account was refused.
 * @param failure - The refusal.
 * @returns A message that names no account or amount.
 */
export function commandFailureText(failure: CommandFailure): string {
  return (
    COMMAND_FAILURE_TEXT[failure.code] ?? 'That change could not be made. Nothing was changed.'
  );
}
