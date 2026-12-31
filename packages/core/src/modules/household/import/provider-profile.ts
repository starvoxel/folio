// ------------------------------
// provider-profile.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The schema of a provider profile: how to recognise one provider's CSV and read its fields. The
 * bundled profiles and the ones a person makes share it (AD-11), so a new provider is a data file.
 */

import { z } from 'zod';

import type { IdSource } from '../../../domain/id.js';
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

/** How a file names its columns: in a header row, or not at all, so the profile names them. */
export const LAYOUT_KIND = { header: 'header', noHeader: 'noHeader' } as const;

/** The version of the profile format, written in every profile file. */
export const PROFILE_FORMAT_VERSION = 1;

const columnName = z.string().trim().min(1);
const columnNames = z.array(columnName).min(1);

const headerLayoutSchema = z.strictObject({
  kind: z.literal(LAYOUT_KIND.header),
  headers: columnNames,
  firstLineMarker: z.string().trim().min(1).optional(),
});

const noHeaderLayoutSchema = z.strictObject({
  kind: z.literal(LAYOUT_KIND.noHeader),
  columns: columnNames,
});

const singleDateSchema = z.strictObject({
  column: columnName,
  format: z.enum(Object.values(DATE_FORMAT)),
});

const splitDateSchema = z.strictObject({ year: columnName, month: columnName, day: columnName });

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

/** A provider profile, as written in a bundled JSON file or kept in the budget file. */
export const providerProfileSchema = z
  .strictObject({
    version: z.literal(PROFILE_FORMAT_VERSION),
    id: z.string().trim().min(1),
    name: z.string().trim().min(1),
    /** The id of the built-in profile a household's own one started from. */
    copiedFrom: z.string().trim().min(1).optional(),
    layout: z.discriminatedUnion('kind', [headerLayoutSchema, noHeaderLayoutSchema]),
    columns: z.strictObject({
      date: z.union([singleDateSchema, splitDateSchema]),
      description: columnNames,
      amount: z.discriminatedUnion('kind', [signedAmountSchema, debitCreditAmountSchema]),
      balance: columnName.optional(),
      currency: columnName.optional(),
      merchantCategory: columnName.optional(),
    }),
    pending: z.strictObject({ column: columnName, values: columnNames }).optional(),
  })
  .superRefine((profile, context) => {
    const known = new Set(layoutColumns(profile.layout).map(foldHeader));
    if (profileColumns(profile).some((name) => !known.has(foldHeader(name)))) {
      context.addIssue({
        code: 'custom',
        path: ['layout'],
        message: 'Every column the profile reads must be named by its layout',
      });
    }
  });

/** A validated provider profile. */
export type ProviderProfile = z.infer<typeof providerProfileSchema>;

/** Starts the id of every profile a household made, so it can never be a built-in one's. */
export const OWN_PROFILE_PREFIX = 'own-';

/**
 * Tell a profile the household made from a built-in one.
 * @param profile - The profile.
 * @returns True when the household made it.
 */
export function isOwnProfile(profile: Pick<ProviderProfile, 'id'>): boolean {
  return profile.id.startsWith(OWN_PROFILE_PREFIX);
}

/** A profile without its identity and origin, which editing never changes. */
export type ProfileContents = Omit<ProviderProfile, 'id' | 'version' | 'copiedFrom'>;

/**
 * @param ids - Supplies the random part.
 * @returns The id of a new profile of the household's own.
 */
export function ownProfileId(ids: IdSource): string {
  return `${OWN_PROFILE_PREFIX}${ids()}`;
}

/**
 * Make a profile of the household's own that copies none.
 * @param id - Its id, from `ownProfileId`.
 * @param contents - Its name and how it reads a file.
 * @returns The profile.
 */
export function ownProfile(id: string, contents: ProfileContents): ProviderProfile {
  return { version: PROFILE_FORMAT_VERSION, id, ...contents };
}

/**
 * Copy a profile for the household to change.
 * @param profile - The profile to copy.
 * @param name - The copy's name.
 * @param ids - Supplies the copy's id.
 * @returns The copy, which reads the same files until it is edited.
 */
export function copyProfile(
  profile: ProviderProfile,
  name: string,
  ids: IdSource,
): ProviderProfile {
  return {
    ...profile,
    id: ownProfileId(ids),
    name,
    copiedFrom: originOf(profile),
  };
}

/**
 * Name the built-in profile a profile goes back to, so a copy of a copy has the same origin.
 * @param profile - The profile.
 * @returns The id of the one it was copied from, or its own.
 */
export function originOf(profile: Pick<ProviderProfile, 'id' | 'copiedFrom'>): string {
  return profile.copiedFrom ?? profile.id;
}

/** How a profile reads a date: one column in a format, or a column each for year, month and day. */
export type DateColumns = ProviderProfile['columns']['date'];

/**
 * The column names a layout gives: the headers to look for, or the names it assigns.
 * @param layout - The profile's layout.
 * @returns The names.
 */
export function layoutColumns(layout: ProviderProfile['layout']): readonly string[] {
  return layout.kind === LAYOUT_KIND.header ? layout.headers : layout.columns;
}

/**
 * List the columns a date is read from.
 * @param date - The profile's date columns.
 * @returns One name, or the year, month and day names.
 */
export function dateColumnNames(date: DateColumns): readonly string[] {
  return 'column' in date ? [date.column] : [date.year, date.month, date.day];
}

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
    ...dateColumnNames(columns.date),
    ...columns.description,
    ...amount,
    ...(columns.balance === undefined ? [] : [columns.balance]),
    ...(columns.currency === undefined ? [] : [columns.currency]),
    ...(columns.merchantCategory === undefined ? [] : [columns.merchantCategory]),
    ...(pending === undefined ? [] : [pending.column]),
  ];
}
