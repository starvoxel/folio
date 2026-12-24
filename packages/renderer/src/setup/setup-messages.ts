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

import { MODULE, type AccountType, type TemplateId } from '@folio/core';

import {
  ACCOUNT_INPUT_FAILURE,
  CATEGORY_INPUT_FAILURE,
  SETUP_STEP_ID,
  type AccountInputFailure,
  type CategoryInputFailure,
  type SetupStepId,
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
  accountProvider: 'Bank or provider (optional)',
  accountType: 'Account type',
  accountBalance: 'Starting balance (optional)',
  accountBalanceHint: 'What the account held when you start. Leave empty if you do not know.',
  accountAnalysis: 'Include this account in spending analysis',
  accountsEmpty: 'No accounts yet. Add at least one to continue.',
  templateLabel: 'Start from',
  noTemplate: 'Choose a set of categories to start from.',
  addCategoryTitle: 'Add a category',
  categoryName: 'Category name',
  categoryParent: 'Inside',
  noParent: 'A main category',
  accountsList: 'Accounts added',
  addAccountTitle: 'Add an account',
  columnAccount: 'Account',
  columnType: 'Type',
  columnBalance: 'Starting balance',
  balanceNotEntered: 'Not entered',
  categoriesList: 'Categories',
  analysisNotChosen: 'Not chosen',
  analysisYes: 'Yes',
  analysisNo: 'No',
  removeNamed: (name: string): string => `Remove ${name}`,
  editNamed: (name: string): string => `Edit ${name}`,
  useCategory: (name: string): string => `Use ${name}`,
  categoryNameOf: (name: string): string => `Name of ${name}`,
  creating: 'Making your budget file…',
  failed: 'Your budget file could not be made. Nothing was changed. Try again.',
  importTitle: 'Import transactions',
  importNote:
    'Add your transactions from the CSV files your bank gives you. Your budget is made first, and you can also import later.',
  importNow: 'Finish and import CSV files',
} as const;

/** The name shown for each module's switch. */
export const MODULE_LABEL: Readonly<Record<string, string>> = {
  [MODULE.household]: 'Household budget',
  [MODULE.networth]: 'Net worth',
};

/** The heading of each screen. */
export const STEP_TITLE: Readonly<Record<SetupStepId, string>> = {
  [SETUP_STEP_ID.basics]: 'Name your budget',
  [SETUP_STEP_ID.accounts]: 'Add your accounts',
  [SETUP_STEP_ID.categories]: 'Choose your categories',
  [SETUP_STEP_ID.import]: SETUP_TEXT.importTitle,
};

/** The label of each account type. */
export const ACCOUNT_TYPE_LABEL: Readonly<Record<AccountType, string>> = {
  chequing: 'Chequing',
  savings: 'Savings',
  creditCard: 'Credit card',
  other: 'Other',
};

/** The label of each category set; the title the template itself carries is shown elsewhere. */
export const TEMPLATE_LABEL: Readonly<Record<TemplateId, string>> = {
  simple: 'Simple',
  detailed: 'Detailed household',
};

/** The message for each reason an account was refused. */
export const ACCOUNT_FAILURE_TEXT: Readonly<Record<AccountInputFailure, string>> = {
  [ACCOUNT_INPUT_FAILURE.nameEmpty]: 'Give the account a name.',
  [ACCOUNT_INPUT_FAILURE.balanceInvalid]: 'Enter the balance as a number, such as 1250.50.',
  [ACCOUNT_INPUT_FAILURE.choiceRequired]: 'Say whether this account counts in spending analysis.',
};

/** The message for each reason a category was refused. */
export const CATEGORY_FAILURE_TEXT: Readonly<Record<CategoryInputFailure, string>> = {
  [CATEGORY_INPUT_FAILURE.nameEmpty]: 'Give the category a name.',
  [CATEGORY_INPUT_FAILURE.unknownParent]: 'Choose a main category to put it in.',
};
