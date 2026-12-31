// ------------------------------
// missing-pending.ts
//
// Author: Starvoxel AI Agent - 2026-12-31
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Finds the account's pending transactions that a file still lists, and those it no longer has, which
 * confirming the import clears (I1.28). Pure: today's date is passed in.
 */

import type { Id } from '../../../domain/id.js';
import { dayNumber, type LocalDate } from '../../../domain/local-date.js';
import type { Money } from '../../../domain/money.js';
import type { HeldPending } from './pending-match.js';

/** A pending transaction the file no longer has. */
export interface MissingPending {
  readonly id: Id<'Transaction'>;
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
  /** The day of the import that last listed it. */
  readonly seenOn: LocalDate;
  /** Whether confirming removes it, until the person changes it. */
  readonly isCleared: boolean;
}

/** What the file shows, and the household's clearing time. */
export interface ClearingInput {
  /** The account's pending transactions that no row of the file lists or may be a version of. */
  readonly absent: readonly HeldPending[];
  /** The dates of every row that was read. */
  readonly dates: readonly LocalDate[];
  /** The dates of the posted ones. */
  readonly postedDates: readonly LocalDate[];
  /** Pending rows that could not be read, any of which may be an absent one. */
  readonly pendingUnread: number;
  /** How far the account's posted data runs, or null with none. */
  readonly coveredThrough: LocalDate | null;
  /** The day of this import. */
  readonly importedOn: LocalDate;
  /** Days since a pending transaction was last listed; null when clearing is off. */
  readonly clearDays: number | null;
}

/**
 * Find the pending transactions this import clears. One stays when its absence proves nothing: the
 * file does not reach its date, is older than the account's data, or has a pending row Folio could
 * not read. One that a closed month holds, itself or through a decided transfer, stays.
 * @param input - What the file shows, and the clearing time.
 * @returns Those last listed more than the clearing time ago, each to be cleared.
 */
export function missingPending(input: ClearingInput): readonly MissingPending[] {
  const { absent, clearDays, importedOn, coveredThrough } = input;
  const [first, last] = rangeOf(input.dates);
  const [, lastPosted] = rangeOf(input.postedDates);
  const isOlder = coveredThrough !== null && (lastPosted === null || lastPosted < coveredThrough);
  if (clearDays === null || first === null || isOlder || input.pendingUnread > 0) {
    return [];
  }
  return absent
    .filter(
      (held) =>
        held.lockedMonth === null &&
        held.decisionLockedMonth === null &&
        first <= held.date &&
        held.date <= last &&
        dayNumber(importedOn) - dayNumber(held.seenOn) > clearDays,
    )
    .map(({ id, date, description, amount, seenOn }) => ({
      id,
      date,
      description,
      amount,
      seenOn,
      isCleared: true,
    }));
}

/**
 * Find the pending transactions whose last-listed date this import moves on.
 * @param listed - Those the file still lists unchanged.
 * @param importedOn - The day of this import.
 * @returns Their ids. One in a closed month cannot change.
 */
export function relistedPending(
  listed: readonly HeldPending[],
  importedOn: LocalDate,
): readonly Id<'Transaction'>[] {
  return listed
    .filter((held) => held.lockedMonth === null && held.seenOn < importedOn)
    .map((held) => held.id);
}

/**
 * @param dates - Some dates.
 * @returns The earliest and the latest, or nulls when there are none.
 */
function rangeOf(
  dates: readonly LocalDate[],
): readonly [LocalDate, LocalDate] | readonly [null, null] {
  const sorted = dates.toSorted();
  const [first, last] = [sorted[0], sorted.at(-1)];
  return first === undefined || last === undefined ? [null, null] : [first, last];
}
