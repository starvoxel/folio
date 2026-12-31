// ------------------------------
// settings-messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text the household settings show, so wording changes in one place. */

import {
  AMOUNT_KIND,
  MAX_PENDING_DAYS,
  MAX_THRESHOLD,
  MONEY_OUT_SIGN,
  PREFERENCE_FAILURE,
  type CommandFailure,
  type ThresholdName,
} from '@folio/core';

import {
  DATE_KIND,
  PROFILE_PROBLEM,
  type AmountKind,
  type DateKind,
  type MoneyOutSign,
  type ProfileProblem,
} from './profile-form.js';

/** The texts of the suspicious-check limits (I1.24). */
export const THRESHOLD_TEXT = {
  title: 'Transactions to check',
  note: 'An import marks transactions that look unusual. These limits decide which. They change the next import, never one already made.',
  newMerchant: 'A large charge from a new merchant',
  repeated: 'The same merchant charging again and again',
  aboveNorm: 'A charge far above what a merchant usually takes',
  foreign: 'A charge in another currency',
  save: 'Save',
  reset: 'Reset to defaults',
  saved: 'Saved. The next import uses these limits.',
} as const;

/** The texts of the transfer window (T1.1). */
export const TRANSFER_WINDOW_TEXT = {
  title: 'Transfers between accounts',
  note: 'Folio suggests a transfer when two of your accounts have opposite amounts this close together. A change affects suggestions only, never a transfer you decided.',
  days: 'Days apart, at most',
  save: 'Save',
  saved: 'Saved. The next suggestions use it.',
  problem: (max: number): string => `Enter a whole number from 0 to ${String(max)}.`,
} as const;

/** The texts of the pending settings (I1.24). */
export const PENDING_DAYS_TEXT = {
  title: 'Pending transactions',
  note: 'A pending transaction can still change or never happen. Folio replaces it when a later file has the posted one, removes it when a later file no longer has it, and marks it when it does not post. A change affects the next import and the marks, never a stored transaction.',
  match: 'Days between it and the posted one, at most',
  wait: 'Days to wait before marking one that has not posted',
  clearing: 'Remove pending transactions that a later file no longer has',
  clear: 'Days without being listed before removing one',
  save: 'Save',
  reset: 'Reset to defaults',
  saved: 'Saved. The next import uses these.',
  problem: `Enter a whole number from 0 to ${String(MAX_PENDING_DAYS)}.`,
} as const;

/** The label of each limit. */
export const THRESHOLD_LABEL: Readonly<Record<ThresholdName, string>> = {
  largeAmount: 'At least this amount',
  largeMultiple: 'And this many times your usual',
  repeatCount: 'At least this many charges',
  repeatWindowDays: 'Within this many days',
  normMultiple: 'This many times the usual charge',
  normMinRows: 'Once it has this many earlier charges',
  homeCurrency: 'Your currency',
};

const MULTIPLE_PROBLEM = `Enter a number from 1 to ${String(MAX_THRESHOLD.multiple)}.`;

/** What to enter when a limit cannot be used. */
export const THRESHOLD_PROBLEM: Readonly<Record<ThresholdName, string>> = {
  largeAmount: 'Enter an amount, such as 500.',
  largeMultiple: MULTIPLE_PROBLEM,
  repeatCount: `Enter a whole number from 2 to ${String(MAX_THRESHOLD.count)}.`,
  repeatWindowDays: `Enter a whole number from 0 to ${String(MAX_THRESHOLD.windowDays)}.`,
  normMultiple: MULTIPLE_PROBLEM,
  normMinRows: `Enter a whole number from 1 to ${String(MAX_THRESHOLD.count)}.`,
  homeCurrency: 'Enter a three-letter code, such as CAD.',
};

/** The texts of the provider profiles (I1.18). */
export const PROFILE_TEXT = {
  title: 'Bank file formats',
  note: 'Folio reads a CSV file with the format that fits it. To change a built-in format, copy it and edit the copy. The copy is used whenever it fits.',
  columnName: 'Format',
  columnSource: 'Made by',
  columnAccounts: 'Accounts that use it',
  builtIn: 'Built in',
  own: 'You',
  sourceOwn: 'Made by you',
  open: (name: string): string => `Open the format ${name}`,
  back: 'Back to formats',
  copy: 'Copy',
  copyName: (name: string): string => `${name} (copy)`,
  nextCopyName: (name: string, count: number): string => `${name} (copy ${String(count)})`,
  edit: 'Edit',
  editTitle: 'Edit a format',
  delete: 'Delete',
  save: 'Save',
  cancel: 'Cancel',
  name: 'Name',
  columnNames: 'Columns in the file',
  columnNamesHint: 'The names in order, with commas between. You can paste the line from the file.',
  hasHeaderRow: 'The file has a line with the column names',
  firstLineMarker: 'Text above that line (optional)',
  firstLineMarkerHint: 'Only files with this text above the column names are read.',
  date: 'Date',
  dateKind: 'How the file gives the date',
  dateColumn: 'Date column',
  dateFormat: 'How the date is written',
  yearColumn: 'Year column',
  monthColumn: 'Month column',
  dayColumn: 'Day column',
  description: 'Description',
  descriptionNote: 'Text from the columns you turn on is joined in the order of the file.',
  noColumns: 'Enter the columns in the file first.',
  amount: 'Amount',
  amountKind: 'How the file gives the amount',
  amountColumn: 'Amount column',
  moneyOut: 'Money going out is',
  debitColumn: 'Money out column',
  creditColumn: 'Money in column',
  others: 'Other columns',
  balanceColumn: 'Balance column',
  currencyColumn: 'Currency column',
  merchantCategoryColumn: 'Bank category column',
  pendingColumn: 'Column that says a row is pending',
  pendingValues: 'Words that mean pending',
  pendingValuesHint: 'With commas between. These rows import as pending.',
  pending: 'Pending rows',
  pendingWhen: (column: string, values: string): string => `${column} is ${values}`,
  notInFile: 'Not in the file',
  chooseColumn: 'Choose a column',
  accounts: 'Accounts',
  takesAccounts: (count: number): string =>
    count === 1
      ? 'Use it for the account that uses the built-in format'
      : `Use it for the ${String(count)} accounts that use the built-in format`,
  takesAccountsNote:
    'Turn this on when your bank changed its files. Leave it off when the copy is for another bank.',
  recognised: 'How the file starts',
  noHeaderRow: 'With the first transaction, not column names',
  headerRow: 'With the column names',
  headerAfter: (marker: string): string => `With “${marker}”, then the column names`,
  notSaved: 'Not saved. Correct the fields marked above.',
  deleteTitle: 'Delete this format?',
  deleteUnused: 'No account uses it.',
  deleteUsed: (count: number): string =>
    `${count === 1 ? '1 account uses' : `${String(count)} accounts use`} it. Transactions already imported stay. The next file you import sets the provider again.`,
  deleteConfirm: 'Delete format',
} as const;

/** The ways a file can give a date. */
export const DATE_KIND_LABEL: Readonly<Record<DateKind, string>> = {
  [DATE_KIND.single]: 'One column',
  [DATE_KIND.split]: 'Year, month and day columns',
};

/** The ways a file can give an amount. */
export const AMOUNT_KIND_LABEL: Readonly<Record<AmountKind, string>> = {
  [AMOUNT_KIND.signed]: 'One column',
  [AMOUNT_KIND.debitCredit]: 'Money out and money in columns',
};

/** The sign that means money going out. */
export const MONEY_OUT_LABEL: Readonly<Record<MoneyOutSign, string>> = {
  [MONEY_OUT_SIGN.negative]: 'Negative',
  [MONEY_OUT_SIGN.positive]: 'Positive',
};

/** What to do about each problem of the profile editor. */
export const PROFILE_PROBLEM_TEXT: Readonly<Record<ProfileProblem, string>> = {
  [PROFILE_PROBLEM.required]: 'This cannot be empty.',
  [PROFILE_PROBLEM.chooseColumn]: 'Choose one of the columns in the file.',
  [PROFILE_PROBLEM.chooseDescription]: 'Turn on at least one column.',
  [PROFILE_PROBLEM.unnamedColumn]: 'Name every column. Two commas have nothing between them.',
  [PROFILE_PROBLEM.repeatedColumn]: 'Give each column its own name.',
  [PROFILE_PROBLEM.nameTaken]: 'There is already a format with this name.',
};

const REFUSAL_TEXT: Readonly<Partial<Record<CommandFailure['code'], string>>> = {
  [PREFERENCE_FAILURE.unknownProfile]: 'This format was already deleted.',
};

/**
 * Say why a settings change was refused.
 * @param failure - The refusal.
 * @returns A message that names nothing from the budget.
 */
export function settingsRefusalText(failure: CommandFailure): string {
  return REFUSAL_TEXT[failure.code] ?? 'That change could not be made. Nothing was changed.';
}
