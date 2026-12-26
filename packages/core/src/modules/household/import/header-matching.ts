// ------------------------------
// header-matching.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** How a profile's column names are matched with a file's header cells. */

/**
 * Fold a header name for matching: trimmed, lower case, inner whitespace collapsed to one space.
 * @param name - A header cell or a profile's column name.
 * @returns The folded name.
 */
export function foldHeader(name: string): string {
  return collapseSpaces(name.toLowerCase());
}

/**
 * Trim a name and collapse its inner whitespace, line breaks included, to one space.
 * @param name - A header cell.
 * @returns The name on one line.
 */
export function collapseSpaces(name: string): string {
  const words: string[] = [];
  let word = '';
  // A character loop, not a regular expression: header cells are untrusted file text.
  for (const char of name) {
    if (char.trim() === '') {
      words.push(word);
      word = '';
    } else {
      word += char;
    }
  }
  words.push(word);
  return words.filter((part) => part !== '').join(' ');
}

/**
 * Tell whether two names are one column to a profile.
 * @param left - A column name.
 * @param right - Another.
 * @returns True when they match after folding.
 */
export function sameColumn(left: string, right: string): boolean {
  return foldHeader(left) === foldHeader(right);
}

/**
 * Find a column in a header row.
 * @param header - The file's header cells.
 * @param name - The column name, matched after folding both.
 * @returns The first matching column's index, or undefined when there is none.
 */
export function findColumn(header: readonly string[], name: string): number | undefined {
  const wanted = foldHeader(name);
  const index = header.findIndex((cell) => foldHeader(cell) === wanted);
  return index === -1 ? undefined : index;
}
