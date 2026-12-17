// ------------------------------
// provider-profile.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The schema of a provider profile: how to recognise one provider's CSV and read its fields. The
 * bundled profiles and the ones a person makes share it (AD-11).
 */

import { z } from 'zod';

import { foldHeader } from './header-matching.js';

/** The date formats a profile can name. `M` and `D` also accept one digit. */
export const DATE_FORMAT = {
  isoDate: 'YYYY-MM-DD',
  slashYearFirst: 'YYYY/MM/DD',
  compact: 'YYYYMMDD',
  slashMonthFirst: 'MM/DD/YYYY',
  slashDayFirst: 'DD/MM/YYYY',
  dashMonthFirst: 'MM-DD-YYYY',
  dashDayFirst: 'DD-MM-YYYY',
} as const;

/** One of the values of `DATE_FORMAT`. */
export type DateFormat = (typeof DATE_FORMAT)[keyof typeof DATE_FORMAT];

/** How a profile reads an amount: one signed column, or a debit and a credit column. */
export const AMOUNT_KIND = { signed: 'signed', debitCredit: 'debitCredit' } as const;

/** Which sign in a signed column means money leaving the account. */
export const MONEY_OUT_SIGN = { negative: 'negative', positive: 'positive' } as const;

const columnName = z.string().trim().min(1);
const dateFormats = Object.values(DATE_FORMAT);

const signedAmountSchema = z.strictObject({
  kind: z.literal(AMOUNT_KIND.signed),
  column: columnName,
  moneyOut: z.enum([MONEY_OUT_SIGN.negative, MONEY_OUT_SIGN.positive]),
});

const debitCreditAmountSchema = z.strictObject({
  kind: z.literal(AMOUNT_KIND.debitCredit),
  debit: columnName,
  credit: columnName,
});

/** A provider profile, as stored in a bundled JSON file or the budget file. */
export const providerProfileSchema = z
  .strictObject({
    id: z.string().trim().min(1),
    name: z.string().trim().min(1),
    detect: z.strictObject({
      headers: z.array(columnName).min(1),
      firstLineMarker: z.string().trim().min(1).optional(),
    }),
    columns: z.strictObject({
      date: columnName,
      description: z.array(columnName).min(1),
      amount: z.discriminatedUnion('kind', [signedAmountSchema, debitCreditAmountSchema]),
      balance: columnName.optional(),
      currency: columnName.optional(),
    }),
    dateFormat: z.enum(dateFormats),
    pending: z
      .strictObject({ column: columnName, values: z.array(z.string().trim().min(1)).min(1) })
      .optional(),
  })
  .superRefine((profile, context) => {
    const detected = new Set(profile.detect.headers.map(foldHeader));
    for (const name of profileColumns(profile)) {
      if (!detected.has(foldHeader(name))) {
        context.addIssue({
          code: 'custom',
          path: ['detect', 'headers'],
          message: 'Every column the profile reads must be one of its detection headers',
        });
      }
    }
  });

/** A validated provider profile. */
export type ProviderProfile = z.infer<typeof providerProfileSchema>;

/** The amount part of a profile. */
export type AmountColumns = ProviderProfile['columns']['amount'];

/**
 * List every column a profile reads.
 * @param profile - The profile, before or after validation.
 * @returns The column names, in the order the profile names them.
 */
export function profileColumns(profile: Pick<ProviderProfile, 'columns' | 'pending'>): string[] {
  const { columns, pending } = profile;
  const amount =
    columns.amount.kind === AMOUNT_KIND.signed
      ? [columns.amount.column]
      : [columns.amount.debit, columns.amount.credit];
  return [
    columns.date,
    ...columns.description,
    ...amount,
    ...(columns.balance === undefined ? [] : [columns.balance]),
    ...(columns.currency === undefined ? [] : [columns.currency]),
    ...(pending === undefined ? [] : [pending.column]),
  ];
}
