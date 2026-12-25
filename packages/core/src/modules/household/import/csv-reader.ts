// ------------------------------
// csv-reader.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Splits CSV text into records without regular expressions: the delimiter, quoted fields, a
 * preamble before the header, and the line each record starts on.
 */

import { err, ok, type Result } from '../../../support/result.js';
import { IMPORT_FAILURE_CODE, importFailure, type ImportFailure } from './import-failures.js';
import { MAX_CSV_ROWS, MAX_LEADING_RECORDS } from './import-limits.js';

/** The delimiters a CSV may use, in the order a tie is settled. */
export const CSV_DELIMITERS = [',', ';', '\t'] as const;

/** One of `CSV_DELIMITERS`. */
export type CsvDelimiter = (typeof CSV_DELIMITERS)[number];

/** One record of the file. `raw` is its text as written, kept for the source fingerprint (AD-8). */
export interface CsvRecord {
  /** The line the record starts on, counted from 1. */
  readonly line: number;
  readonly fields: readonly string[];
  readonly raw: string;
}

/** A CSV split into the lines before the header, the header and the data rows. */
export interface CsvTable {
  readonly delimiter: CsvDelimiter;
  readonly preamble: readonly CsvRecord[];
  readonly header: CsvRecord;
  readonly rows: readonly CsvRecord[];
}

const QUOTE = '"';
// The delimiter is chosen from the first records only, so a 20 MB file is not split three times.
const DELIMITER_SAMPLE_RECORDS = 100;

/**
 * Read CSV text into a table. The header is the first record with the most common column count;
 * records before it are preamble. Every later row must have the header's column count.
 * @param text - The decoded file.
 * @returns The table, or the first structural failure, naming its line.
 */
export function readCsv(text: string): Result<CsvTable, ImportFailure> {
  const delimiter = detectDelimiter(text);
  const split = splitRecords(text, delimiter, MAX_CSV_ROWS + MAX_LEADING_RECORDS);
  if (!split.ok) {
    return split;
  }
  const records = split.value;
  const width = modalWidth(records);
  const headerIndex = records.findIndex((record) => record.fields.length === width);
  const header = records[headerIndex];
  if (header === undefined || width < 2) {
    return err(importFailure(IMPORT_FAILURE_CODE.noHeader));
  }
  const rows = records.slice(headerIndex + 1);
  if (rows.length > MAX_CSV_ROWS) {
    return tooManyRecords();
  }
  const misfit = rows.find((record) => record.fields.length !== width);
  if (misfit !== undefined) {
    return err(importFailure(IMPORT_FAILURE_CODE.wrongColumnCount, misfit.line));
  }
  if (rows.length === 0) {
    return err(importFailure(IMPORT_FAILURE_CODE.noRows));
  }
  return ok({ delimiter, preamble: records.slice(0, headerIndex), header, rows });
}

/**
 * Pick the delimiter that splits the most sample records into the same number of columns (more
 * than one); a tie goes to the wider split, then to the order of `CSV_DELIMITERS`.
 * @param text - The decoded file.
 * @returns The delimiter.
 */
export function detectDelimiter(text: string): CsvDelimiter {
  const scored = CSV_DELIMITERS.map((delimiter) => {
    const split = splitRecords(text, delimiter, DELIMITER_SAMPLE_RECORDS, true);
    const records = split.ok ? split.value : [];
    const width = modalWidth(records);
    const count = records.filter((record) => record.fields.length === width).length;
    return { delimiter, width, count: width > 1 ? count : 0 };
  });
  const best = scored.reduce((winner, candidate) =>
    candidate.count > winner.count ||
    (candidate.count === winner.count && candidate.width > winner.width)
      ? candidate
      : winner,
  );
  return best.delimiter;
}

/**
 * The most common column count; a tie goes to the wider one.
 * @param records - The records.
 * @returns The count, or 0 when there are no records.
 */
function modalWidth(records: readonly CsvRecord[]): number {
  const counts = new Map<number, number>();
  for (const record of records) {
    counts.set(record.fields.length, (counts.get(record.fields.length) ?? 0) + 1);
  }
  let best = 0;
  let bestCount = 0;
  for (const [width, count] of counts) {
    if (count > bestCount || (count === bestCount && width > best)) {
      best = width;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Split text into records. Blank lines are skipped; `""` inside a quoted field is one quote, and a
 * quote inside an unquoted field is kept as text.
 * @param text - The decoded file.
 * @param delimiter - The field delimiter.
 * @param limit - The most records allowed.
 * @param isSample - True to stop quietly at the limit instead of failing.
 * @returns The records, or why the text cannot be split.
 */
export function splitRecords(
  text: string,
  delimiter: CsvDelimiter,
  limit: number,
  isSample = false,
): Result<readonly CsvRecord[], ImportFailure> {
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = '';
  let isQuoted = false;
  let recordStart = 0;
  let recordLine = 1;
  let line = 1;
  const endRecord = (end: number, next: number): void => {
    fields.push(field);
    const isBlank = fields.length === 1 && field === '' && end === recordStart;
    if (!isBlank) {
      records.push({ line: recordLine, fields, raw: text.slice(recordStart, end) });
    }
    fields = [];
    field = '';
    recordStart = next;
  };
  let index = 0;
  while (index < text.length) {
    const char = text.charAt(index);
    const following = text.charAt(index + 1);
    const breakLength = char === '\r' && following === '\n' ? 2 : 1;
    if (isQuoted) {
      if (char === QUOTE && following === QUOTE) {
        field += QUOTE;
        index += 2;
        continue;
      }
      isQuoted = char !== QUOTE;
      if (isQuoted) {
        field += char;
        // A CRLF inside quotes is one line break, counted at its LF.
        line += char === '\n' || (char === '\r' && breakLength === 1) ? 1 : 0;
      }
    } else if (char === QUOTE && field.length === 0) {
      isQuoted = true;
    } else if (char === delimiter) {
      fields.push(field);
      field = '';
    } else if (char === '\r' || char === '\n') {
      endRecord(index, index + breakLength);
      index += breakLength;
      line += 1;
      recordLine = line;
      if (records.length > limit) {
        return isSample ? ok(records.slice(0, limit)) : tooManyRecords();
      }
      continue;
    } else {
      field += char;
    }
    index += 1;
  }
  if (isQuoted) {
    return isSample
      ? ok(records)
      : err(importFailure(IMPORT_FAILURE_CODE.unclosedQuote, recordLine));
  }
  endRecord(text.length, text.length);
  return records.length > limit && !isSample ? tooManyRecords() : ok(records);
}

/**
 * The failure for a file with too many records.
 * @returns The failure.
 */
function tooManyRecords(): Result<never, ImportFailure> {
  return err(importFailure(IMPORT_FAILURE_CODE.tooManyRows));
}
