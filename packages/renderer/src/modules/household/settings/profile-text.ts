// ------------------------------
// profile-text.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Writes what a provider profile reads, for its row and its detail view. */

import {
  AMOUNT_KIND,
  isOwnProfile,
  LAYOUT_KIND,
  layoutColumns,
  type ProviderProfile,
} from '@folio/core';

import { householdIds } from '../test-ids.js';
import type { DetailItem } from '../../../ui/fluent/index.js';
import { MONEY_OUT_LABEL, PROFILE_TEXT } from './settings-messages.js';

const SEPARATOR = ', ';

/**
 * @param profile - The profile.
 * @returns Who made it.
 */
export function profileSource(profile: ProviderProfile): string {
  return isOwnProfile(profile) ? PROFILE_TEXT.own : PROFILE_TEXT.builtIn;
}

/**
 * @param layout - The profile's layout.
 * @returns What comes before the first transaction, which decides whether a file fits.
 */
function startText(layout: ProviderProfile['layout']): string {
  if (layout.kind === LAYOUT_KIND.noHeader) {
    return PROFILE_TEXT.noHeaderRow;
  }
  return layout.firstLineMarker === undefined
    ? PROFILE_TEXT.headerRow
    : PROFILE_TEXT.headerAfter(layout.firstLineMarker);
}

/**
 * @param columns - What the profile reads.
 * @returns The date's column with its format, or its three columns.
 */
function dateText(columns: ProviderProfile['columns']): string {
  const { date } = columns;
  return 'column' in date
    ? `${date.column} (${date.format})`
    : [date.year, date.month, date.day].join(SEPARATOR);
}

/**
 * @param columns - What the profile reads.
 * @returns The lines about the amount: the column and its sign, or the two columns.
 */
function amountItems(columns: ProviderProfile['columns']): readonly DetailItem[] {
  const { amount } = columns;
  const ids = householdIds.settings.profile;
  return amount.kind === AMOUNT_KIND.signed
    ? [
        { label: PROFILE_TEXT.amountColumn, value: amount.column, testId: ids.fact('amount') },
        {
          label: PROFILE_TEXT.moneyOut,
          value: MONEY_OUT_LABEL[amount.moneyOut],
          testId: ids.fact('money-out'),
        },
      ]
    : [
        { label: PROFILE_TEXT.debitColumn, value: amount.debit, testId: ids.fact('debit') },
        { label: PROFILE_TEXT.creditColumn, value: amount.credit, testId: ids.fact('credit') },
      ];
}

/**
 * List what a profile reads.
 * @param profile - The profile.
 * @returns The labelled values of its detail view.
 */
export function profileItems(profile: ProviderProfile): readonly DetailItem[] {
  const ids = householdIds.settings.profile;
  const { columns, layout, pending } = profile;
  return [
    {
      label: PROFILE_TEXT.columnNames,
      value: layoutColumns(layout).join(SEPARATOR),
      testId: ids.fact('columns'),
    },
    { label: PROFILE_TEXT.recognised, value: startText(layout), testId: ids.fact('start') },
    { label: PROFILE_TEXT.date, value: dateText(columns), testId: ids.fact('date') },
    {
      label: PROFILE_TEXT.description,
      value: columns.description.join(SEPARATOR),
      testId: ids.fact('description'),
    },
    ...amountItems(columns),
    {
      label: PROFILE_TEXT.balanceColumn,
      value: columns.balance ?? PROFILE_TEXT.notInFile,
      testId: ids.fact('balance'),
    },
    {
      label: PROFILE_TEXT.currencyColumn,
      value: columns.currency ?? PROFILE_TEXT.notInFile,
      testId: ids.fact('currency'),
    },
    {
      label: PROFILE_TEXT.merchantCategoryColumn,
      value: columns.merchantCategory ?? PROFILE_TEXT.notInFile,
      testId: ids.fact('merchantCategory'),
    },
    {
      label: PROFILE_TEXT.pending,
      value:
        pending === undefined
          ? PROFILE_TEXT.notInFile
          : PROFILE_TEXT.pendingWhen(pending.column, pending.values.join(SEPARATOR)),
      testId: ids.fact('pending'),
    },
  ];
}

/**
 * Name a copy so it does not clash with a profile there is.
 * @param name - The name of the profile copied.
 * @param taken - The names in use.
 * @returns A free name.
 */
export function copyName(name: string, taken: readonly string[]): string {
  let candidate = PROFILE_TEXT.copyName(name);
  for (let count = 2; taken.includes(candidate); count += 1) {
    candidate = PROFILE_TEXT.nextCopyName(name, count);
  }
  return candidate;
}
