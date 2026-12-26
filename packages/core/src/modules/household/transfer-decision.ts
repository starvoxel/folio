// ------------------------------
// transfer-decision.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the household decided about transfers (T1.2, T1.13): the only part of pairing that is stored. */

import type { Id } from '../../domain/id.js';
import { TRANSFER_TREATMENT, type CountsAs } from './household-account.js';
import type { LineRef } from './transaction.js';

/** The kinds of decision. */
export const TRANSFER_DECISION = {
  confirmed: 'confirmed',
  dismissed: 'dismissed',
  markedOut: 'markedOut',
} as const;

/** Where an untracked transfer out can go; savings and spending are the values of `CountsAs`. */
export const TRANSFER_DESTINATION = {
  savings: TRANSFER_TREATMENT.savings,
  spending: TRANSFER_TREATMENT.spending,
  investment: 'investment',
} as const;

/** Where a marked transfer out went. */
export type TransferDestination =
  | { readonly kind: CountsAs }
  | {
      /** Always savings (T1.6). The entry is not checked, since another module owns it. */
      readonly kind: typeof TRANSFER_DESTINATION.investment;
      readonly entryId: Id<'Entry'>;
    };

/** Two lines confirmed or dismissed as one transfer. */
export interface PairDecision {
  readonly id: Id<'TransferDecision'>;
  readonly kind: typeof TRANSFER_DECISION.confirmed | typeof TRANSFER_DECISION.dismissed;
  /** The side the money left. */
  readonly from: LineRef;
  /** The side it reached. */
  readonly to: LineRef;
}

/** A line marked as a transfer out with no other side to pair. */
export interface TransferOut {
  readonly id: Id<'TransferDecision'>;
  readonly kind: typeof TRANSFER_DECISION.markedOut;
  readonly from: LineRef;
  readonly destination: TransferDestination;
}

/** One decision about a transfer. */
export type TransferDecision = PairDecision | TransferOut;

/**
 * List the lines a decision takes out of the search. A dismissed pair takes none: each side may
 * still pair with another line.
 * @param decision - The decision.
 * @returns The lines.
 */
export function decidedBy(decision: TransferDecision): readonly LineRef[] {
  if (decision.kind === TRANSFER_DECISION.markedOut) {
    return [decision.from];
  }
  return decision.kind === TRANSFER_DECISION.confirmed ? [decision.from, decision.to] : [];
}
