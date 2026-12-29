// ------------------------------
// import-seams.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The points where other plans join import staging: rules suggest a category (C) and transfer
 * matching suggests a pair (T). `NULL_SEAMS` stands in where a plan has not filled one.
 */

import type { Id } from '../../../domain/id.js';
import type { LocalDate, YearMonth } from '../../../domain/local-date.js';
import type { Money } from '../../../domain/money.js';
import type { LineRef, RuleMatch, SourceCell } from '../transaction.js';

/** What a seam is told about one staged row. */
export interface SeamRow {
  readonly accountId: Id<'Account'>;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
}

/** The other side of a row that looks like a transfer. */
export interface TransferSuggestion {
  readonly counterpart: LineRef;
  readonly date: LocalDate;
  /** The locked month the other side is in, so the two cannot be paired (T1.12); null when open. */
  readonly lockedMonth: YearMonth | null;
}

/** What the rules are told about one staged row. */
export interface RuleRow extends SeamRow {
  /** The profile that read the file, whose own rules run on it (C1.5). */
  readonly profileId: string;
  readonly cells: readonly SourceCell[];
}

/** The rules engine's part in staging. */
export interface RulesSeam {
  /** The rule that fits each row, in their order; null where none does. */
  readonly suggestCategories: (rows: readonly RuleRow[]) => readonly (RuleMatch | null)[];
}

/** Transfer matching's part in staging. */
export interface TransfersSeam {
  /** Takes the rows together, since two of them never share a match; answers in their order. */
  readonly suggestTransfers: (rows: readonly SeamRow[]) => readonly (TransferSuggestion | null)[];
}

/** Every seam staging calls. */
export interface ImportSeams {
  readonly rules: RulesSeam;
  readonly transfers: TransfersSeam;
}

/** Seams that suggest nothing, so rows arrive uncategorized (plan decision 6). */
export const NULL_SEAMS: ImportSeams = {
  rules: { suggestCategories: (rows) => rows.map(() => null) },
  transfers: { suggestTransfers: (rows) => rows.map(() => null) },
};
