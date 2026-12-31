// ------------------------------
// import-messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text of importing: the dialog and the places it opens from, so wording changes in one place. */

import { describeImportFailure, FAILURE, PENDING_FAILURE, type CommandFailure } from '@folio/core';

import { DROP_OUTCOME, type DropOutcome } from './drop-outcome.js';
import { FILE_PROBLEM_KIND, type FileProblem, type UnreadFile } from './import-flow.js';

/**
 * @param count - How many transactions.
 * @returns Such as "1 transaction" or "14 transactions".
 */
function transactions(count: number): string {
  return count === 1 ? '1 transaction' : `${String(count)} transactions`;
}

/**
 * @param count - How many pending transactions.
 * @returns Such as "1 pending transaction is" or "3 pending transactions are".
 */
function pendingOnes(count: number): string {
  return count === 1 ? '1 pending transaction is' : `${String(count)} pending transactions are`;
}

/**
 * @param count - How many pending transactions.
 * @returns Such as "1 pending transaction was" or "3 pending transactions were".
 */
function pendingWere(count: number): string {
  return count === 1 ? '1 pending transaction was' : `${String(count)} pending transactions were`;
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
  pendingNote: (waitDays: number): string =>
    `Your bank has not posted these yet. They count in your spending but not in the balance. A later import can replace each one once it posts. One that has not posted ${waitDays === 1 ? '1 day' : `${String(waitDays)} days`} later is marked, so you can remove it or keep it.`,
  pendingLabel: 'Pending transactions',
  pendingDate: 'Date',
  pendingDescription: 'Description',
  pendingAmount: 'Amount',
  pendingStatus: 'Status',
  pendingActions: 'Actions',
  pending: 'Pending',
  unresolved: 'Has not posted',
  removePending: 'Remove',
  keepPending: 'Keep as posted',
  pendingAction: (action: string, date: string, description: string): string =>
    `${action}: ${date}, ${description}`,
  pendingRemoved: 'Removed. The purchase no longer counts.',
  pendingKept: 'Kept as posted.',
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
  pendingRows: (count: number): string =>
    `${pendingOnes(count)} left out, because the date or amount could not be read. Import a newer file once your bank posts ${count === 1 ? 'it' : 'them'}.`,
  pendingLocked: (count: number, months: string): string =>
    `${count === 1 ? '1 row looks' : `${String(count)} rows look`} like a later version of a pending transaction in a closed month, so ${count === 1 ? 'it is' : 'they are'} not added unless you keep ${count === 1 ? 'it' : 'them'}. To use the new version instead, reopen ${months} first.`,
  pendingPairLocked: (count: number, months: string): string =>
    `${count === 1 ? '1 row looks' : `${String(count)} rows look`} like a later version of a pending transaction whose transfer is in a closed month, so ${count === 1 ? 'it is' : 'they are'} added beside it. To replace it instead, reopen ${months} first.`,
  unresolved: (count: number): string =>
    `After this import, ${pendingOnes(count)} overdue to post. Remove or keep ${count === 1 ? 'it' : 'them'} on the account’s page.`,
  pendingMatch: (date: string, description: string, amount: string): string =>
    `Pending: ${date}, ${description}, ${amount}.`,
  stillPending: 'Your bank has not posted this row yet.',
  addedBeside: 'This row is added beside it.',
  matchMonthClosed: 'Its month is closed, so it cannot change.',
  matchTransferClosed: 'The other side of its transfer is in a closed month, so it cannot change.',
  changesSplit: 'Its split changes: the largest part takes the difference.',
  lockedTransfers: (count: number, months: string): string =>
    `To pair ${count === 1 ? '1 likely transfer' : `${String(count)} likely transfers`}, reopen ${months} first.`,
  signHint: 'Purchases and withdrawals should be negative. If they are not, do not import.',
  nothingToAdd: 'This file has no transaction to add.',
  onlyRelisted: (count: number): string =>
    `This file has no transaction to add. Importing it records that ${pendingOnes(count)} still pending.`,
  dataThrough: (date: string): string => `After this import the account has data through ${date}.`,
  summary: 'Summary',
  months: 'What each month gets',
  columnMonth: 'Month',
  columnAdded: 'To add',
  columnReplaced: 'Replaced',
  columnMoneyIn: 'Money in',
  columnMoneyOut: 'Money out',
  columnDuplicates: 'Duplicates',
  columnSkipped: 'In a closed month',
  transactions: 'Transactions in this file',
  rows: 'Rows of the file',
  columnDate: 'Date',
  columnDescription: 'Description',
  columnAmount: 'Amount',
  columnCategory: 'Category',
  columnStatus: 'Status',
  columnKeep: 'Keep',
  columnReplace: 'Replace pending',
  uncategorized: 'Uncategorized',
  keepsCategory: 'Unchanged',
  chosenByRule: (rule: string): string => `Rule: ${rule}`,
  keepRow: (date: string, description: string): string =>
    `Keep the duplicate of ${date}, ${description}`,
  usePending: (date: string, description: string): string =>
    `Keep the pending transaction of ${date}, ${description}`,
  keepCounted: (date: string, description: string): string =>
    `Keep ${date}, ${description}, which a closed month may already count`,
  replaceRow: (date: string, description: string): string =>
    `Replace the pending transaction with ${date}, ${description}`,
  onlyPending: 'Pending transactions do not change how far the account’s data runs.',
  added: (count: number, replaced: number, cleared: number): string =>
    [
      `${transactions(count)} added.`,
      ...(replaced === 0 ? [] : [`${pendingWere(replaced)} replaced.`]),
      ...(cleared === 0 ? [] : [`${pendingWere(cleared)} removed.`]),
    ].join(' '),
  missing: 'Pending transactions to remove',
  missingRows: 'What this import removes',
  missingNote:
    'This file no longer has these, so they were probably cancelled. This import removes them. Untick one to keep it.',
  columnSeen: 'Last listed',
  columnClear: 'Remove',
  clearRow: (date: string, description: string, amount: string): string =>
    `Remove: ${date}, ${description}, ${amount}`,
} as const;

/** The texts of the step for a file no format fits (I1.4). */
export const MAPPING_TEXT = {
  progress: 'Step 2 of 3: Match the columns',
  progressCheck: 'Step 3 of 3: Check what will be added',
  intro:
    'Folio does not know the columns in this file. Say what each one is, and it reads the next file like this by itself. Your answers are kept as a new format when you import.',
  nameHint:
    'Use the name of the bank, as on the account. You can change the format later in Settings.',
  samples: 'What the columns hold',
  column: 'Column',
  sampleRows: ['First row', 'Second row', 'Third row'],
  unlisted:
    'Some columns are not listed, because they have no name or share one. To use one of them, give it its own name in the file, then choose the file again.',
  columnAt: (position: number): string => `Column ${String(position)}`,
  notReady: 'Correct the fields marked above to go on.',
  unreadable: (reason: string): string =>
    `The file could not be read this way. ${reason} Check the choices above.`,
  signHint:
    'Purchases and withdrawals should be negative. If they are not, go back and change the amount.',
  newFormat: (name: string): string => `${name} (new format, kept when you import)`,
} as const;

/** What each row's badge says. */
export const ROW_MARK_TEXT = {
  toAdd: 'New',
  duplicate: 'Duplicate, skipped',
  duplicateKept: 'Duplicate, kept',
  locked: 'Closed month, skipped',
  skipped: 'Skipped',
  replaces: 'Replaces pending',
  alreadyCounted: 'Already counted, skipped',
  maybeCounted: 'May be counted, skipped',
  pending: 'Pending',
  pendingSkipped: 'Pending, skipped',
  pendingMatch: 'New, matches pending',
  pendingMaybe: 'New, may match pending',
  suspicious: 'Check this',
  transfer: 'Likely transfer',
  transferLocked: 'Transfer, other side closed',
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
  [PENDING_FAILURE.notPending]:
    'A pending transaction this file replaces has changed. Go back, choose the file again and check it. Nothing was added.',
};

/**
 * Say why an import was refused.
 * @param failure - The refusal.
 * @returns A message that names no account or amount.
 */
export function refusalText(failure: CommandFailure): string {
  return REFUSAL_TEXT[failure.code] ?? 'The import could not be made. Nothing was added.';
}

/**
 * Say why a pending transaction was not removed or kept.
 * @param failure - The refusal.
 * @returns A message that names nothing from the budget.
 */
export function pendingRefusalText(failure: CommandFailure): string {
  return failure.code === FAILURE.monthLocked
    ? 'It is in a closed month, or its transfer is. Reopen the month first. Nothing was changed.'
    : 'That change could not be made. Nothing was changed.';
}
