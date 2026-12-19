// ------------------------------
// date-parsing.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Reads a date, from one cell in a profile's date format or from separate parts, into a `LocalDate`. */

import { parseLocalDate, type LocalDate } from '../../../domain/local-date.js';
import { DATE_FORMAT, type DateColumns, type DateFormat } from './provider-profile.js';

/** The parts of a date in the order a format writes them, as text. */
interface DateFields {
  readonly year: string;
  readonly month: string;
  readonly day: string;
}

/**
 * Split a cell into three parts on a separator, or null when it does not have exactly three.
 * @param text - The trimmed cell.
 * @param separator - The separator.
 * @returns The three parts.
 */
function threeParts(text: string, separator: string): readonly [string, string, string] | null {
  const parts = text.split(separator);
  const [first, second, third] = parts;
  return parts.length === 3 && first !== undefined && second !== undefined && third !== undefined
    ? [first, second, third]
    : null;
}

/** Where each part sits in a separated date: 0, 1 or 2. */
type PartPositions = { readonly [Part in keyof DateFields]: 0 | 1 | 2 };

/**
 * Build a reader for formats with a separator.
 * @param separator - The separator between the parts.
 * @param positions - Where the year, month and day sit.
 * @returns A function from the cell to its parts, or null when the shape is wrong.
 */
function separated(
  separator: string,
  positions: PartPositions,
): (text: string) => DateFields | null {
  return (text) => {
    const parts = threeParts(text, separator);
    return parts === null
      ? null
      : { year: parts[positions.year], month: parts[positions.month], day: parts[positions.day] };
  };
}

const YEAR_FIRST: PartPositions = { year: 0, month: 1, day: 2 };
const MONTH_FIRST: PartPositions = { month: 0, day: 1, year: 2 };
const DAY_FIRST: PartPositions = { day: 0, month: 1, year: 2 };

const READERS: Readonly<Record<DateFormat, (text: string) => DateFields | null>> = {
  [DATE_FORMAT.isoDate]: separated('-', YEAR_FIRST),
  [DATE_FORMAT.slashYearFirst]: separated('/', YEAR_FIRST),
  [DATE_FORMAT.compact]: (text) =>
    text.length === 8
      ? { year: text.slice(0, 4), month: text.slice(4, 6), day: text.slice(6, 8) }
      : null,
  [DATE_FORMAT.slashMonthFirst]: separated('/', MONTH_FIRST),
  [DATE_FORMAT.slashDayFirst]: separated('/', DAY_FIRST),
  [DATE_FORMAT.dashMonthFirst]: separated('-', MONTH_FIRST),
  [DATE_FORMAT.dashDayFirst]: separated('-', DAY_FIRST),
};

/**
 * Tell whether text is one or more ASCII digits and no longer than a limit.
 * @param text - The text.
 * @param maxLength - The most digits allowed.
 * @returns True when it is.
 */
function isDigits(text: string, maxLength: number): boolean {
  if (text.length === 0 || text.length > maxLength) {
    return false;
  }
  return text.split('').every((char) => char >= '0' && char <= '9');
}

/**
 * Read a date cell. The year has four digits; the month and day one or two.
 * @param text - The cell.
 * @param format - The profile's date format.
 * @returns The date, or null when the cell is not a real date in that format.
 */
export function parseDateCell(text: string, format: DateFormat): LocalDate | null {
  const fields = READERS[format](text.trim());
  return fields === null ? null : dateFromFields(fields);
}

/**
 * Read a row's date the way a profile says: one cell in a format, or a cell each for its parts.
 * @param date - The profile's date columns.
 * @param cell - Reads a cell of the row by column name.
 * @returns The date, or null when it is not a real date.
 */
export function parseDateColumns(
  date: DateColumns,
  cell: (name: string) => string,
): LocalDate | null {
  if ('column' in date) {
    return parseDateCell(cell(date.column), date.format);
  }
  return dateFromFields({
    year: cell(date.year).trim(),
    month: cell(date.month).trim(),
    day: cell(date.day).trim(),
  });
}

/**
 * Check a date's parts and build the date.
 * @param fields - The year, month and day as text.
 * @returns The date, or null when a part is not digits or the day does not exist.
 */
function dateFromFields(fields: DateFields): LocalDate | null {
  const { year, month, day } = fields;
  if (year.length !== 4 || !isDigits(year, 4) || !isDigits(month, 2) || !isDigits(day, 2)) {
    return null;
  }
  const parsed = parseLocalDate(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
  return parsed.ok ? parsed.value : null;
}
