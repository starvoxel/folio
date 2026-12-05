// ------------------------------
// observation.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { id } from '../domain/id.js';
import { localDate } from '../domain/local-date.js';
import { money } from '../domain/money.js';
import {
  latestAtOrBefore,
  OBSERVATION_SOURCE,
  observationsFor,
  type Observation,
  type ObservationSource,
} from './observation.js';

const subject = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const other = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
const observation = (
  n: number,
  date: string,
  cents: number,
  source: ObservationSource,
  about = subject,
): Observation => ({
  id: id<'Observation'>(`cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`),
  subject: about,
  date: localDate(date),
  value: money(cents),
  source,
});

describe('latestAtOrBefore', () => {
  describe('severalDates', () => {
    it('returnsTheLatestOnOrBeforeTheDay', () => {
      const all = [
        observation(1, '2026-01-31', 100, OBSERVATION_SOURCE.imported),
        observation(2, '2026-02-28', 200, OBSERVATION_SOURCE.imported),
        observation(3, '2026-03-31', 300, OBSERVATION_SOURCE.imported),
      ];
      expect(latestAtOrBefore(all, subject, localDate('2026-03-15'))?.value).toBe(200);
      expect(latestAtOrBefore(all, subject, localDate('2026-02-28'))?.value).toBe(200);
      expect(latestAtOrBefore(all, subject, localDate('2026-01-30'))).toBeNull();
    });
  });

  describe('severalSourcesOnOneDate', () => {
    it('prefersThePersonsWordToAFileAndTheLaterAddedAmongEquals', () => {
      const day = '2026-02-28';
      const imported = observation(1, day, 100, OBSERVATION_SOURCE.imported);
      const confirmed = observation(2, day, 200, OBSERVATION_SOURCE.confirmed);
      const entered = observation(3, day, 300, OBSERVATION_SOURCE.entered);
      const when = localDate(day);
      expect(latestAtOrBefore([imported, confirmed], subject, when)?.value).toBe(200);
      expect(latestAtOrBefore([confirmed, imported], subject, when)?.value).toBe(200);
      expect(latestAtOrBefore([confirmed, entered], subject, when)?.value).toBe(300);
      expect(latestAtOrBefore([entered, confirmed], subject, when)?.value).toBe(200);
    });
  });

  describe('aLaterObservation', () => {
    it('neverChangesAnEarlierLookup', () => {
      fc.assert(
        fc.property(
          fc.array(fc.tuple(fc.integer({ min: 1, max: 28 }), fc.integer({ min: 0, max: 9 })), {
            maxLength: 8,
          }),
          fc.integer({ min: 1, max: 28 }),
          (rows, lookup) => {
            const base = rows.map(([day, cents], n) =>
              observation(n + 1, `2026-03-${String(day).padStart(2, '0')}`, cents, 'imported'),
            );
            const when = localDate(`2026-03-${String(lookup).padStart(2, '0')}`);
            const later = observation(99, '2026-04-01', 5, OBSERVATION_SOURCE.confirmed);
            expect(latestAtOrBefore([...base, later], subject, when)).toEqual(
              latestAtOrBefore(base, subject, when),
            );
          },
        ),
      );
    });
  });

  describe('anotherSubject', () => {
    it('isNotMixedIn', () => {
      const all = [observation(1, '2026-01-31', 100, OBSERVATION_SOURCE.imported, other)];
      expect(latestAtOrBefore(all, subject, localDate('2026-12-31'))).toBeNull();
    });
  });
});

describe('observationsFor', () => {
  describe('aSubjectWithSeveralValues', () => {
    it('listsThemEarliestDateFirstAndByWhenAddedOnOneDate', () => {
      const a = observation(1, '2026-03-31', 3, OBSERVATION_SOURCE.imported);
      const b = observation(2, '2026-01-31', 1, OBSERVATION_SOURCE.imported);
      const c = observation(3, '2026-03-31', 4, OBSERVATION_SOURCE.confirmed);
      const x = observation(4, '2026-02-28', 9, OBSERVATION_SOURCE.imported, other);
      expect(observationsFor([a, b, x, c], subject)).toEqual([b, a, c]);
    });
  });
});
