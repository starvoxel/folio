// ------------------------------
// setup-messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Every text the setup dialog shows, so wording changes in one place.
 */

import type { AccountType } from '@folio/core';

import {
  ACCOUNT_INPUT_FAILURE,
  SETUP_STEP_ID,
  type AccountInputFailure,
  type OwnSetupStepId,
} from './setup-draft.js';

/** Every text the setup dialog shows, in one place. */
export const SETUP_TEXT = {
  stepOf: (position: number, total: number): string =>
    `Step ${String(position)} of ${String(total)}`,
  back: 'Back',
  next: 'Next',
  finish: 'Finish',
  close: 'Close',
  closeNote: 'You can close at any step. Your budget is made with what you entered.',
  add: 'Add',
  save: 'Save',
  cancel: 'Cancel',
  actions: 'Actions',
  editing: 'Editing',
  name: 'Budget name',
  modules: 'What do you want to track?',
  accountName: 'Account name',
  accountType: 'Account type',
  accountBalance: 'Starting balance (optional)',
  accountBalanceHint: 'What the account held when you start. Leave empty if you do not know.',
  accountsEmpty: 'No accounts yet. Add at least one to continue.',
  accountsList: 'Accounts added',
  addAccountTitle: 'Add an account',
  columnAccount: 'Account',
  columnType: 'Type',
  columnBalance: 'Starting balance',
  balanceNotEntered: 'Not entered',
  removeNamed: (name: string): string => `Remove ${name}`,
  editNamed: (name: string): string => `Edit ${name}`,
  creating: 'Making your budget file…',
  failed: 'Your budget file could not be made. Nothing was changed. Try again.',
  importTitle: 'Import transactions',
  importNote:
    'Add your transactions from the CSV files your bank gives you. Your budget is made first, and you can also import later.',
  importNow: 'Finish and import CSV files',
} as const;

/** The heading of each of the dialog's own screens. */
export const STEP_TITLE: Readonly<Record<OwnSetupStepId, string>> = {
  [SETUP_STEP_ID.basics]: 'Name your budget',
  [SETUP_STEP_ID.accounts]: 'Add your accounts',
  [SETUP_STEP_ID.import]: SETUP_TEXT.importTitle,
};

/** The label of each account type. */
export const ACCOUNT_TYPE_LABEL: Readonly<Record<AccountType, string>> = {
  chequing: 'Chequing',
  savings: 'Savings',
  creditCard: 'Credit card',
  other: 'Other',
};

/** The message for each reason an account was refused. */
export const ACCOUNT_FAILURE_TEXT: Readonly<Record<AccountInputFailure, string>> = {
  [ACCOUNT_INPUT_FAILURE.nameEmpty]: 'Give the account a name.',
  [ACCOUNT_INPUT_FAILURE.balanceInvalid]: 'Enter the balance as a number, such as 1250.50.',
};
