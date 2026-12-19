// ------------------------------
// import-seams.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The points where other plans join import staging: rules suggest a category (C) and transfer
 * matching suggests a pair (T). Both ship as null implementations until those plans fill them.
 */

import type { Id } from '../../../domain/id.js';
import type { LocalDate } from '../../../domain/local-date.js';
import type { Money } from '../../../domain/money.js';

/** What a seam is told about one staged row. */
export interface SeamRow {
  readonly accountId: Id<'Account'>;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
}

/** A suggested transfer pair; the transfers plan defines what it carries beyond the counterpart. */
export interface TransferSuggestion {
  readonly counterpartId: string;
}

/** The rules engine's part in staging. */
export interface RulesSeam {
  readonly suggestCategory: (row: SeamRow) => Id<'Category'> | null;
}

/** Transfer matching's part in staging. */
export interface TransfersSeam {
  readonly suggestTransfer: (row: SeamRow) => TransferSuggestion | null;
}

/** Every seam staging calls. */
export interface ImportSeams {
  readonly rules: RulesSeam;
  readonly transfers: TransfersSeam;
}

/** Seams that suggest nothing, so rows arrive uncategorized (plan decision 6). */
export const NULL_SEAMS: ImportSeams = {
  rules: { suggestCategory: () => null },
  transfers: { suggestTransfer: () => null },
};
