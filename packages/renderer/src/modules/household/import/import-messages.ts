// ------------------------------
// import-messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text of importing: the dialog and the places it opens from, so wording changes in one place. */

import { describeImportFailure, FAILURE, type CommandFailure } from '@folio/core';

import { DROP_OUTCOME, type DropOutcome } from './drop-outcome.js';
import { FILE_PROBLEM_KIND, type FileProblem, type UnreadFile } from './import-flow.js';

/**
 * @param count - How many transactions.
 * @returns Such as "1 transaction" or "14 transactions".
 */
function transactions(count: number): string {
  return count === 1 ? '1 transaction' : `${String(count)} transactions`;
}

/** The texts of the setup dialog's import screen and of an account's Transactions card. */
export const IMPORT_ENTRY_TEXT = {
  setupTitle: 'Import transactions',
  setupNote:
    'Add your transactions from the CSV files your bank gives you. Your budget is made first, and you can also import later.',
  setupNow: 'Finish and import CSV files',
  cardTitle: 'Transactions',
  importCsv: 'Import CSV files',
  empty: 'No transactions yet. Import a CSV file to add them.',
  imported: (count: number): string =>
    `Transactions in this account: ${String(count)}. A list of them is not available yet.`,
} as const;

/** What the overlay says while files are dragged over the window. */
export const DROP_TEXT: Readonly<
  Record<DropOutcome, { readonly title: string; readonly note: string }>
> = {
  [DROP_OUTCOME.import]: {
    title: 'Drop CSV files to import them',
    note: 'You check every transaction before anything is added.',
  },
  [DROP_OUTCOME.noBudget]: {
    title: 'No budget is open',
    note: 'Imported transactions go into the open budget, so there is nowhere to put them yet.',
  },
  [DROP_OUTCOME.busy]: {
    title: 'Finish setting up first',
    note: 'Then drop the files again to import them.',
  },
};

/** Every fixed text of the import dialog. */
export const IMPORT_TEXT = {
  title: 'Import a CSV file',
  progressChoose: 'Step 1 of 2: Choose a file',
  progressCheck: 'Step 2 of 2: Check what will be added',
  progressDone: 'Import finished',
  intro:
    'Choose the CSV files you downloaded from your bank, or drop them on this window. You see every row before anything is added.',
  privacy: 'Files are read on this computer only.',
  chooseFile: 'Choose CSV files',
  dialogFilter: 'CSV files',
  reading: 'Reading the file…',
  next: 'Next',
  back: 'Back',
  close: 'Close',
  closeNote: 'Nothing is added until you choose Import.',
  import: 'Import',
  done: 'Done',
  nextFile: 'Next file',
  waiting: (count: number): string =>
    count === 1 ? '1 more file to check.' : `${String(count)} more files to check.`,
  file: 'File',
  provider: 'Provider',
  account: 'Account',
  accountPlaceholder: 'Choose an account',
  accountHint: 'Choose the account this file is from.',
  takesProvider: (provider: string): string =>
    `Importing sets the provider of this account to ${provider}.`,
  noAccounts: 'There is no account to import into. Add one on the Accounts page first.',
  gap: (through: string, first: string): string =>
    `This account has data through ${through}, and this file starts on ${first}. Transactions in between may be missing.`,
  lockedRows: (count: number): string =>
    `${transactions(count)} in a closed month will be skipped. The rest can still be imported.`,
  pendingRows: (count: number): string => `${transactions(count)} still pending were left out.`,
  signHint: 'Purchases and withdrawals should be negative. If they are not, do not import.',
  nothingToAdd: 'This file has no transaction to add.',
  dataThrough: (date: string): string => `After this import the account has data through ${date}.`,
  months: 'What each month gets',
  columnMonth: 'Month',
  columnAdded: 'To add',
  columnMoneyIn: 'Money in',
  columnMoneyOut: 'Money out',
  columnDuplicates: 'Duplicates',
  columnSkipped: 'In a closed month',
  rows: 'Rows of the file',
  columnDate: 'Date',
  columnDescription: 'Description',
  columnAmount: 'Amount',
  columnCategory: 'Category',
  columnStatus: 'Status',
  columnKeep: 'Keep',
  uncategorized: 'Uncategorized',
  keepRow: (date: string, description: string): string =>
    `Keep the duplicate of ${date}, ${description}`,
  added: (count: number): string => `${transactions(count)} added.`,
} as const;

/** What each row's badge says. */
export const ROW_MARK_TEXT = {
  toAdd: 'New',
  duplicate: 'Duplicate, skipped',
  duplicateKept: 'Duplicate, kept',
  locked: 'Closed month, skipped',
  suspicious: 'Check this',
} as const satisfies Readonly<Record<string, string>>;

const HOST_PROBLEM_TEXT: Readonly<
  Record<Exclude<FileProblem['kind'], typeof FILE_PROBLEM_KIND.invalid>, string>
> = {
  [FILE_PROBLEM_KIND.notFound]: 'The file is missing or was moved. Nothing was added.',
  [FILE_PROBLEM_KIND.unreadable]:
    'Folio could not read the file. Check that you can open it, then try again. Nothing was added.',
};

/**
 * Say which file was not read and why (I1.16): the reason and the row or column, never a cell's
 * content.
 * @param unread - The file and its problem.
 * @returns The sentences to show.
 */
export function unreadFileText(unread: UnreadFile): string {
  const { name, problem } = unread;
  const reason =
    problem.kind === FILE_PROBLEM_KIND.invalid
      ? `${describeImportFailure(problem.failure)} Nothing was added.`
      : HOST_PROBLEM_TEXT[problem.kind];
  return `${name}: ${reason}`;
}

const REFUSAL_TEXT: Readonly<Partial<Record<CommandFailure['code'], string>>> = {
  [FAILURE.monthLocked]: 'A month in this file was closed. Nothing was added.',
  [FAILURE.accountArchived]: 'This account is archived. Nothing was added.',
};

/**
 * Say why an import was refused.
 * @param failure - The refusal.
 * @returns A message that names no account or amount.
 */
export function refusalText(failure: CommandFailure): string {
  return REFUSAL_TEXT[failure.code] ?? 'The import could not be made. Nothing was added.';
}
