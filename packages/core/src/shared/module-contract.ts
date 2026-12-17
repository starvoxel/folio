// ------------------------------
// module-contract.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * What a module may declare to the shared core: references to shared records, close items and
 * published functions (AD-2).
 */

import type { YearMonth } from '../domain/local-date.js';
import type { BudgetModel } from '../budget/model.js';

/** The kinds of shared record a module may refer to, and so may block the deletion of (AD-2). */
export const REFERENCEABLE_KIND = {
  account: 'Account',
} as const;

/** One of the referenceable kinds. */
export type ReferenceableKind = (typeof REFERENCEABLE_KIND)[keyof typeof REFERENCEABLE_KIND];

/** Where a module keeps ids of shared records, declared so a delete can be refused (design 12). */
export interface ReferenceDeclaration {
  readonly kind: ReferenceableKind;
  /** The module's part that holds the ids. */
  readonly part: string;
  /** Every id of the kind in that part's content. */
  readonly idsIn: (content: unknown) => readonly string[];
}

/** A step a module adds to a month's close checklist. */
export interface CloseItem {
  readonly code: string;
}

/** How a module takes part in closing a month (design 8). */
export interface CloseParticipant {
  /** The checklist items the module adds for a month. */
  readonly items: (model: BudgetModel, month: YearMonth) => readonly CloseItem[];
  /** The figures the module stores in its own part when the month closes. */
  readonly freeze: (model: BudgetModel, month: YearMonth) => unknown;
}

/** One read-only function a module publishes for others to use (design 7). */
export interface PublishedFunction {
  readonly name: string;
  readonly read: unknown;
}
