// ------------------------------
// name-list.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Reads and writes a list of names as one line of CSV, so a person can paste a bank file's header
 * line as it is.
 */

import { detectDelimiter, splitRecords } from './csv-reader.js';

const NAME_DELIMITER = ',';
const QUOTE = '"';
const MUST_QUOTE = [NAME_DELIMITER, ';', '\t', QUOTE];

/**
 * Split a line into names. Only the first line counts.
 * @param text - The line, delimited as a bank's file may be.
 * @returns The names, trimmed, in order; an empty one where the line names nothing.
 */
export function parseNameList(text: string): readonly string[] {
  const split = splitRecords(text, detectDelimiter(text), 1, true);
  const [record] = split.ok ? split.value : [];
  return record?.fields.map((name) => name.trim()) ?? [];
}

/**
 * Write names as one line, which `parseNameList` splits into the same names.
 * @param names - The names.
 * @returns The line.
 */
export function formatNameList(names: readonly string[]): string {
  return names
    .map((name) =>
      MUST_QUOTE.some((char) => name.includes(char))
        ? `${QUOTE}${name.replaceAll(QUOTE, QUOTE + QUOTE)}${QUOTE}`
        : name,
    )
    .join(NAME_DELIMITER);
}
