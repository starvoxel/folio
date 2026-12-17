// ------------------------------
// observation.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Dated values observed about a subject, such as a balance, and the queries for the latest one at a
 * date.
 */

import type { Id } from '../domain/id.js';
import type { LocalDate } from '../domain/local-date.js';
import type { Money } from '../domain/money.js';

/** Where an observed value came from. */
export const OBSERVATION_SOURCE = {
  imported: 'imported',
  confirmed: 'confirmed',
  entered: 'entered',
} as const;

/** One of the observation sources. */
export type ObservationSource = (typeof OBSERVATION_SOURCE)[keyof typeof OBSERVATION_SOURCE];

/** What an observation is about: an account, or a net worth entry. */
export type ObservationSubject = Id<'Account'> | Id<'Entry'>;

/**
 * A dated value for a subject (AD-2): the known balance of an imported file, a confirmed balance and a valuation
 * the person typed are all this one record, so no module keeps its own list of balances.
 */
export interface Observation {
  readonly id: Id<'Observation'>;
  readonly subject: ObservationSubject;
  /** The value is true at the end of this day. */
  readonly date: LocalDate;
  readonly value: Money;
  readonly source: ObservationSource;
  readonly note?: string | undefined;
}

/**
 * Which source wins when two values share a date: the person's word over a file. A confirmed and a
 * typed value are both the person's, so they rank alike and the one added later wins.
 */
const SOURCE_RANK: Readonly<Record<ObservationSource, number>> = {
  [OBSERVATION_SOURCE.imported]: 1,
  [OBSERVATION_SOURCE.confirmed]: 2,
  [OBSERVATION_SOURCE.entered]: 2,
};

/**
 * Find a subject's value as it stood at the end of a date.
 * @param observations - Every observation, oldest added first.
 * @param subject - What the value is about.
 * @param date - The day to look at.
 * @returns The latest observation dated on or before the day, or null when none is. On one date
 * the person's word beats a file, and among equals the one added later wins.
 */
export function latestAtOrBefore(
  observations: readonly Observation[],
  subject: ObservationSubject,
  date: LocalDate,
): Observation | null {
  return observations.reduce<Observation | null>((best, candidate) => {
    if (candidate.subject !== subject || candidate.date > date) {
      return best;
    }
    if (best === null || candidate.date > best.date) {
      return candidate;
    }
    return candidate.date === best.date && SOURCE_RANK[candidate.source] >= SOURCE_RANK[best.source]
      ? candidate
      : best;
  }, null);
}

/**
 * List every observation of a subject.
 * @param observations - Every observation, oldest added first.
 * @param subject - What the values are about.
 * @returns Its observations, earliest date first; on one date the order they were added in.
 */
export function observationsFor(
  observations: readonly Observation[],
  subject: ObservationSubject,
): readonly Observation[] {
  return observations
    .map((observation, order) => ({ observation, order }))
    .filter(({ observation }) => observation.subject === subject)
    .sort((a, b) =>
      a.observation.date === b.observation.date
        ? a.order - b.order
        : a.observation.date < b.observation.date
          ? -1
          : 1,
    )
    .map(({ observation }) => observation);
}
