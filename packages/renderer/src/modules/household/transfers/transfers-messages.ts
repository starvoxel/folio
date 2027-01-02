// ------------------------------
// transfers-messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text the Transfers view shows, so wording changes in one place. */

import {
  FAILURE,
  TRANSFER_DESTINATION,
  TRANSFER_FAILURE,
  type CommandFailure,
  type TransferDestination,
} from '@folio/core';

import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel, formatMonthLabel } from '../../../app/month-label.js';
import type { RowMark } from '../../../ui/fluent/index.js';
import { TRANSFER_ROW, type TransferLine, type TransferRow } from './transfer-view.js';

/** The texts of the view. */
export const TRANSFERS_TEXT = {
  noBudget: 'Open a budget, or make a new one, to see its transfers.',
  noHousehold: 'Transfers show while Household is on and this Folio can read its data.',
  title: 'Transfers',
  note: 'A confirmed transfer is not spending or income, unless an account it goes into is set to count as spending.',
  empty: (days: number): string =>
    `No transfers yet. Folio suggests one when two of your accounts have opposite amounts ${withinDays(days)}.`,
  from: 'From',
  to: 'To',
  amount: 'Amount',
  status: 'Status',
  actions: 'Actions',
  lostLine: 'No longer in this file',
  notTracked: 'Not one of your accounts',
  confirm: 'Confirm',
  dismiss: 'Not a transfer',
  unpair: 'Unpair',
  unmark: 'Unmark',
  confirmed: 'The transfer is confirmed.',
  dismissed: 'These two will not be suggested again.',
  unpaired: 'The two are no longer paired.',
  marked: 'It counts as a transfer out.',
  unmarked: 'It no longer counts as a transfer out.',
  linesTitle: (month: string): string => `Not in a transfer in ${month}`,
  linesNote: 'Pair one with its other side yourself, or say that money left your accounts.',
  noLines: 'Nothing. Choose another month at the top to see more.',
  date: 'Date',
  description: 'Description',
  account: 'Account',
  open: 'Pair or mark',
  back: 'Back to transfers',
  lineTitle: 'Pair or mark a transaction',
  candidatesTitle: 'Pair with',
  candidatesNote: 'These have exactly the opposite amount in another account, closest date first.',
  noCandidates: 'No other account has a transaction with exactly the opposite amount.',
  pair: 'Pair',
  markTitle: 'Transfer out',
  markNote: 'Use this when the money went somewhere that is not one of your accounts here.',
  countsAs: 'It counts as',
  mark: 'Mark as transfer out',
} as const;

/** What a transfer out can count as, with what each means. */
export const COUNTS_AS_TEXT = {
  [TRANSFER_DESTINATION.savings]: {
    label: 'Savings',
    description: 'Money put aside, such as in a savings account elsewhere.',
  },
  [TRANSFER_DESTINATION.spending]: {
    label: 'Spending',
    description: 'Money that is gone, such as a loan payment.',
  },
} as const;

const DESTINATION_TEXT: Readonly<Record<TransferDestination['kind'], string>> = {
  [TRANSFER_DESTINATION.savings]: 'Counts as savings.',
  [TRANSFER_DESTINATION.spending]: 'Counts as spending.',
  [TRANSFER_DESTINATION.investment]: 'Went to an investment. Counts as savings.',
};

/**
 * Write a row's badge; a second line says more where it needs it.
 * @param row - The row.
 * @returns The badge.
 */
export function transferStatus(row: TransferRow): RowMark {
  switch (row.kind) {
    case TRANSFER_ROW.suggested:
      return { label: 'To check', tone: 'plain' };
    case TRANSFER_ROW.alternative:
      return {
        label: 'Other match',
        tone: 'plain',
        detail: 'One of the two has a closer match.',
      };
    case TRANSFER_ROW.locked: {
      const detail = `Reopen ${formatMonthLabel(row.month)} to pair them.`;
      return { label: 'Closed month', tone: 'warning', detail };
    }
    case TRANSFER_ROW.confirmed:
      return { label: 'Confirmed', tone: 'plain' };
    case TRANSFER_ROW.markedOut: {
      const detail = DESTINATION_TEXT[row.destination.kind];
      return { label: 'Transfer out', tone: 'plain', detail };
    }
  }
}

/**
 * @param days - The transfer window.
 * @returns How close the two dates must be.
 */
function withinDays(days: number): string {
  if (days === 0) {
    return 'on the same day';
  }
  return days === 1 ? 'within 1 day' : `within ${String(days)} days`;
}

/**
 * @param line - A line, or null when a damaged file lost its transaction.
 * @returns What tells it from the others beside its amount: its account, day and description.
 */
export function lineName(line: TransferLine | null): string {
  return line === null
    ? TRANSFERS_TEXT.lostLine
    : `${line.accountName}, ${formatDayLabel(line.date)}, ${line.description}`;
}

/**
 * Name a row's button after its item, for people who hear the buttons without the row.
 * @param label - The button's label.
 * @param amount - What moved.
 * @param from - Where from, as `lineName` writes it.
 * @param to - Where to.
 * @returns The accessible name, which starts with the label.
 */
export function pairActionName(label: string, amount: string, from: string, to: string): string {
  return `${label}: ${amount} from ${from} to ${to}`;
}

/**
 * Name the button of a single line after it.
 * @param label - The button's label.
 * @param line - The line.
 * @returns The accessible name, which starts with the label.
 */
export function lineActionName(label: string, line: TransferLine): string {
  return `${label}: ${formatMoney(line.amount)}, ${lineName(line)}`;
}

const REFUSAL_TEXT: Readonly<Partial<Record<CommandFailure['code'], string>>> = {
  [TRANSFER_FAILURE.alreadyDecided]: 'One of these is already part of a transfer.',
};

/**
 * Say why a decision about a transfer was refused.
 * @param failure - The refusal.
 * @returns A message that names the closed months, and no account or amount.
 */
export function transferRefusalText(failure: CommandFailure): string {
  if (failure.code === FAILURE.monthLocked) {
    const months = failure.months.map(formatMonthLabel).join(' and ');
    return failure.months.length === 1
      ? `${months} is closed, so nothing was changed. Reopen it first.`
      : `${months} are closed, so nothing was changed. Reopen them first.`;
  }
  return REFUSAL_TEXT[failure.code] ?? 'That change could not be made. Nothing was changed.';
}
