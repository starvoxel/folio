// ------------------------------
// profile-form.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * A provider profile as the editor's fields, and back to a profile. The form keeps what each kind
 * of date and amount needs, so switching the kind and back loses nothing.
 */

import {
  AMOUNT_KIND,
  DATE_FORMAT,
  err,
  formatNameList,
  LAYOUT_KIND,
  layoutColumns,
  MONEY_OUT_SIGN,
  ok,
  parseNameList,
  sameColumn,
  type DateFormat,
  type ProfileContents,
  type ProviderProfile,
  type Result,
} from '@folio/core';

/** How the file gives a date: in one column, or in a column each for its parts. */
export const DATE_KIND = { single: 'single', split: 'split' } as const;

/** One of the values of `DATE_KIND`. */
export type DateKind = (typeof DATE_KIND)[keyof typeof DATE_KIND];

/** One of the values of `AMOUNT_KIND`. */
export type AmountKind = (typeof AMOUNT_KIND)[keyof typeof AMOUNT_KIND];

/** One of the values of `MONEY_OUT_SIGN`. */
export type MoneyOutSign = (typeof MONEY_OUT_SIGN)[keyof typeof MONEY_OUT_SIGN];

/** The fields that hold a column's name, or nothing while none is chosen. */
export const COLUMN_FIELDS = [
  'dateColumn',
  'yearColumn',
  'monthColumn',
  'dayColumn',
  'amountColumn',
  'debitColumn',
  'creditColumn',
  'balanceColumn',
  'currencyColumn',
  'merchantCategoryColumn',
  'pendingColumn',
] as const;

/** One of `COLUMN_FIELDS`. */
export type ColumnField = (typeof COLUMN_FIELDS)[number];

/** Everything the editor holds. */
export interface ProfileForm extends Readonly<Record<ColumnField, string>> {
  readonly name: string;
  readonly hasHeaderRow: boolean;
  /** The column names as one line, as in the file. */
  readonly columnNames: string;
  readonly firstLineMarker: string;
  readonly dateKind: DateKind;
  readonly dateFormat: DateFormat;
  readonly descriptionColumns: readonly string[];
  readonly amountKind: AmountKind;
  readonly moneyOut: MoneyOutSign;
  readonly pendingValues: string;
}

/** Why a field cannot be used. */
export const PROFILE_PROBLEM = {
  required: 'required',
  chooseColumn: 'chooseColumn',
  chooseDescription: 'chooseDescription',
  unnamedColumn: 'unnamedColumn',
  repeatedColumn: 'repeatedColumn',
  nameTaken: 'nameTaken',
} as const;

/** One of the values of `PROFILE_PROBLEM`. */
export type ProfileProblem = (typeof PROFILE_PROBLEM)[keyof typeof PROFILE_PROBLEM];

/** The problem of each field that has one. */
export type ProfileProblems = Readonly<Partial<Record<keyof ProfileForm, ProfileProblem>>>;

/** A form with nothing filled in. */
export const EMPTY_PROFILE_FORM: ProfileForm = {
  name: '',
  hasHeaderRow: true,
  columnNames: '',
  firstLineMarker: '',
  dateKind: DATE_KIND.single,
  dateColumn: '',
  dateFormat: DATE_FORMAT.isoDate,
  yearColumn: '',
  monthColumn: '',
  dayColumn: '',
  descriptionColumns: [],
  amountKind: AMOUNT_KIND.signed,
  amountColumn: '',
  moneyOut: MONEY_OUT_SIGN.negative,
  debitColumn: '',
  creditColumn: '',
  balanceColumn: '',
  currencyColumn: '',
  merchantCategoryColumn: '',
  pendingColumn: '',
  pendingValues: '',
};

/**
 * Open a profile in the editor.
 * @param profile - The profile.
 * @returns The fields.
 */
export function profileForm(profile: ProviderProfile): ProfileForm {
  const { columns, layout, pending } = profile;
  const names = layoutColumns(layout);
  // A profile may write a column's name in another case than its layout; the lists offer the
  // layout's names, so the fields hold those.
  const listed = (name = ''): string => names.find((column) => sameColumn(column, name)) ?? name;
  const split = 'column' in columns.date ? null : columns.date;
  const single = 'column' in columns.date ? columns.date : null;
  const signed = columns.amount.kind === AMOUNT_KIND.signed ? columns.amount : null;
  const debitCredit = columns.amount.kind === AMOUNT_KIND.signed ? null : columns.amount;
  return {
    name: profile.name,
    hasHeaderRow: layout.kind === LAYOUT_KIND.header,
    columnNames: formatNameList(names),
    firstLineMarker: layout.kind === LAYOUT_KIND.header ? (layout.firstLineMarker ?? '') : '',
    dateKind: split === null ? DATE_KIND.single : DATE_KIND.split,
    dateColumn: listed(single?.column),
    dateFormat: single?.format ?? DATE_FORMAT.isoDate,
    yearColumn: listed(split?.year),
    monthColumn: listed(split?.month),
    dayColumn: listed(split?.day),
    descriptionColumns: columns.description.map(listed),
    amountKind: columns.amount.kind,
    amountColumn: listed(signed?.column),
    moneyOut: signed?.moneyOut ?? MONEY_OUT_SIGN.negative,
    debitColumn: listed(debitCredit?.debit),
    creditColumn: listed(debitCredit?.credit),
    balanceColumn: listed(columns.balance),
    currencyColumn: listed(columns.currency),
    merchantCategoryColumn: listed(columns.merchantCategory),
    pendingColumn: listed(pending?.column),
    pendingValues: formatNameList(pending?.values ?? []),
  };
}

/**
 * List the columns the fields can choose from. A name that repeats counts once in a file with a
 * header row, where the first such column is read.
 * @param form - The fields.
 * @returns The names typed, in order.
 */
export function formColumns(form: ProfileForm): readonly string[] {
  const names = parseNameList(form.columnNames);
  return names.filter(
    (name, index) => name !== '' && names.findIndex((other) => sameColumn(other, name)) === index,
  );
}

/**
 * Tell why the typed column names cannot be used. A file with no header row is read by position, so
 * there each column needs a name of its own.
 * @param form - The fields.
 * @returns The problem, or null.
 */
function columnNamesProblem(form: ProfileForm): ProfileProblem | null {
  const typed = parseNameList(form.columnNames);
  if (typed.every((name) => name === '')) {
    return PROFILE_PROBLEM.required;
  }
  if (form.hasHeaderRow || formColumns(form).length === typed.length) {
    return null;
  }
  return typed.includes('') ? PROFILE_PROBLEM.unnamedColumn : PROFILE_PROBLEM.repeatedColumn;
}

/**
 * List the column fields that must hold a column.
 * @param form - The fields.
 * @returns Those of the chosen kinds of date and amount, and the optional ones that are filled in.
 */
function neededColumns(form: ProfileForm): readonly ColumnField[] {
  const optional: readonly ColumnField[] = [
    'balanceColumn',
    'currencyColumn',
    'merchantCategoryColumn',
    'pendingColumn',
  ];
  return [
    ...DATE_COLUMNS[form.dateKind],
    ...AMOUNT_COLUMNS[form.amountKind],
    ...optional.filter((field) => form[field] !== ''),
  ];
}

const DATE_COLUMNS: Readonly<Record<DateKind, readonly ColumnField[]>> = {
  [DATE_KIND.single]: ['dateColumn'],
  [DATE_KIND.split]: ['yearColumn', 'monthColumn', 'dayColumn'],
};

const AMOUNT_COLUMNS: Readonly<Record<AmountKind, readonly ColumnField[]>> = {
  [AMOUNT_KIND.signed]: ['amountColumn'],
  [AMOUNT_KIND.debitCredit]: ['debitColumn', 'creditColumn'],
};

/**
 * Find every field that cannot be used, so all of them show at once.
 * @param form - The fields.
 * @returns The problems; empty when the form can be saved.
 */
function problemsOf(form: ProfileForm): ProfileProblems {
  const columns = formColumns(form);
  const names = columnNamesProblem(form);
  return {
    ...(form.name.trim() === '' && { name: PROFILE_PROBLEM.required }),
    ...(names !== null && { columnNames: names }),
    ...(descriptionsOf(form).length === 0 && {
      descriptionColumns: PROFILE_PROBLEM.chooseDescription,
    }),
    ...(form.pendingColumn !== '' &&
      pendingValuesOf(form).length === 0 && { pendingValues: PROFILE_PROBLEM.required }),
    ...Object.fromEntries(
      neededColumns(form)
        .filter((field) => !columns.includes(form[field]))
        .map((field) => [field, PROFILE_PROBLEM.chooseColumn]),
    ),
  };
}

/**
 * @param form - The fields.
 * @returns The chosen description columns the file still has.
 */
function descriptionsOf(form: ProfileForm): readonly string[] {
  const columns = formColumns(form);
  return form.descriptionColumns.filter((name) => columns.includes(name));
}

/**
 * @param form - The fields.
 * @returns The words that mean a row is pending.
 */
function pendingValuesOf(form: ProfileForm): readonly string[] {
  return parseNameList(form.pendingValues).filter((value) => value !== '');
}

/**
 * @param form - The fields.
 * @returns How the file names its columns.
 */
function layoutOf(form: ProfileForm): ProviderProfile['layout'] {
  const names = [...formColumns(form)];
  const firstLineMarker = form.firstLineMarker.trim();
  return form.hasHeaderRow
    ? {
        kind: LAYOUT_KIND.header,
        headers: names,
        ...(firstLineMarker !== '' && { firstLineMarker }),
      }
    : { kind: LAYOUT_KIND.noHeader, columns: names };
}

/**
 * Read the editor.
 * @param form - The fields.
 * @returns What the profile becomes, or every field that cannot be used.
 */
export function readProfileForm(form: ProfileForm): Result<ProfileContents, ProfileProblems> {
  const problems = problemsOf(form);
  if (Object.keys(problems).length > 0) {
    return err(problems);
  }
  return ok({
    name: form.name.trim(),
    layout: layoutOf(form),
    columns: {
      date:
        form.dateKind === DATE_KIND.single
          ? { column: form.dateColumn, format: form.dateFormat }
          : { year: form.yearColumn, month: form.monthColumn, day: form.dayColumn },
      description: [...descriptionsOf(form)],
      amount:
        form.amountKind === AMOUNT_KIND.signed
          ? { kind: AMOUNT_KIND.signed, column: form.amountColumn, moneyOut: form.moneyOut }
          : {
              kind: AMOUNT_KIND.debitCredit,
              debit: form.debitColumn,
              credit: form.creditColumn,
            },
      ...(form.balanceColumn !== '' && { balance: form.balanceColumn }),
      ...(form.currencyColumn !== '' && { currency: form.currencyColumn }),
      ...(form.merchantCategoryColumn !== '' && {
        merchantCategory: form.merchantCategoryColumn,
      }),
    },
    ...(form.pendingColumn !== '' && {
      pending: { column: form.pendingColumn, values: [...pendingValuesOf(form)] },
    }),
  });
}
