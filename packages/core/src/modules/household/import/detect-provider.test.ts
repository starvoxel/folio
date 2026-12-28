// ------------------------------
// detect-provider.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { unwrapResult } from '../../../support/result.js';
import {
  DEBIT_CREDIT_CSV,
  DEBIT_CREDIT_PROFILE,
  OWN_PROFILE,
  SIGNED_CSV,
  SIGNED_PROFILE,
} from '#tests/support/csv-import-profiles.js';
import { readCsv } from './csv-reader.js';
import { DETECTION_KIND, detectProvider, scoreProfile } from './detect-provider.js';
import { DATE_FORMAT, LAYOUT_KIND, type ProviderProfile } from './provider-profile.js';

const PROFILES = [SIGNED_PROFILE, DEBIT_CREDIT_PROFILE];
type HeaderLayout = Extract<ProviderProfile['layout'], { kind: typeof LAYOUT_KIND.header }>;

const SIGNED_LAYOUT: HeaderLayout = {
  kind: LAYOUT_KIND.header,
  headers: ['Posted Date', 'Payee', 'Memo', 'Amount', 'Status'],
};
const DEBIT_CREDIT_LAYOUT: HeaderLayout = {
  kind: LAYOUT_KIND.header,
  headers: ['Date', 'Transaction', 'Withdrawals', 'Deposits', 'Balance'],
};
const signedTable = unwrapResult(readCsv(SIGNED_CSV));
const debitCreditTable = unwrapResult(readCsv(DEBIT_CREDIT_CSV));

/** The signed profile with one detection header fewer, so it fits the same files less well. */
const LOOSER_PROFILE: ProviderProfile = {
  ...SIGNED_PROFILE,
  id: 'invented-looser',
  layout: { kind: LAYOUT_KIND.header, headers: ['Posted Date', 'Payee', 'Memo', 'Amount'] },
  pending: undefined,
};

describe('detectProvider', () => {
  describe('signedFile', () => {
    it('matchesTheSignedProfile', () => {
      expect(detectProvider(signedTable, PROFILES)).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
        alternatives: [],
      });
    });
  });

  describe('debitCreditFile', () => {
    it('matchesTheDebitCreditProfile', () => {
      expect(detectProvider(debitCreditTable, PROFILES)).toEqual({
        kind: DETECTION_KIND.matched,
        profile: DEBIT_CREDIT_PROFILE,
        alternatives: [],
      });
    });
  });

  describe('theHouseholdsOwnCopyOfAProfile', () => {
    const looser: ProviderProfile = {
      ...OWN_PROFILE,
      layout: { kind: LAYOUT_KIND.header, headers: ['Posted Date', 'Payee', 'Memo', 'Amount'] },
      pending: undefined,
    };

    it('winsOverTheOneItCopies', () => {
      expect(detectProvider(signedTable, [...PROFILES, OWN_PROFILE])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: OWN_PROFILE,
        alternatives: [SIGNED_PROFILE],
      });
    });

    it('winsOverTheOneItCopiesEvenWhenThatFitsBetter', () => {
      expect(detectProvider(signedTable, [looser, ...PROFILES])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: looser,
        alternatives: [SIGNED_PROFILE],
      });
    });

    it('losesToAnUnrelatedProfileThatFitsBetter', () => {
      const unrelated = { ...looser, copiedFrom: DEBIT_CREDIT_PROFILE.id };
      expect(detectProvider(signedTable, [unrelated, ...PROFILES])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
        alternatives: [],
      });
    });

    it('keepsTheOriginalAsAnAlternativeWhenTheCopyFitsBetter', () => {
      const closer = {
        ...OWN_PROFILE,
        columns: {
          ...OWN_PROFILE.columns,
          date: { column: 'Posted Date', format: DATE_FORMAT.slashMonthFirst },
        },
      };
      const table = unwrapResult(
        readCsv('Posted Date,Payee,Memo,Amount,Status\n01/25/2026,Cafe,,-4.50,Posted'),
      );
      expect(detectProvider(table, [closer, ...PROFILES])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: closer,
        alternatives: [SIGNED_PROFILE],
      });
    });
  });

  describe('twoOwnCopiesOfTheSameLayout', () => {
    it('needMapping', () => {
      const second = { ...OWN_PROFILE, id: `${OWN_PROFILE.id}-2` };
      expect(detectProvider(signedTable, [OWN_PROFILE, second]).kind).toBe(
        DETECTION_KIND.needsMapping,
      );
    });
  });

  describe('extraColumnsAndOtherCase', () => {
    it('stillMatches', () => {
      const table = unwrapResult(
        readCsv('POSTED DATE,payee,Memo,Amount,Status,Extra\n1,2,3,4,5,6'),
      );
      expect(detectProvider(table, PROFILES)).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
        alternatives: [],
      });
    });
  });

  describe('moreSpecificProfileFits', () => {
    it('matchesTheMoreSpecificProfile', () => {
      expect(detectProvider(signedTable, [LOOSER_PROFILE, SIGNED_PROFILE])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
        alternatives: [],
      });
    });
  });

  describe('sameHeadersInAnotherOrder', () => {
    it('matchesTheProfileWithThatOrder', () => {
      const reordered: ProviderProfile = {
        ...SIGNED_PROFILE,
        id: 'invented-reordered',
        layout: {
          kind: LAYOUT_KIND.header,
          headers: ['Amount', 'Posted Date', 'Payee', 'Memo', 'Status'],
        },
      };
      expect(detectProvider(signedTable, [reordered, SIGNED_PROFILE])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
        alternatives: [],
      });
    });
  });

  describe('sameHeadersAnotherDateFormat', () => {
    it('matchesTheProfileWhoseDatesRead', () => {
      const dayFirst: ProviderProfile = {
        ...DEBIT_CREDIT_PROFILE,
        id: 'invented-day-first',
        columns: {
          ...DEBIT_CREDIT_PROFILE.columns,
          date: { column: 'Date', format: DATE_FORMAT.slashDayFirst },
        },
      };
      const table = unwrapResult(
        readCsv('Date,Transaction,Withdrawals,Deposits,Balance\n01/25/2026,Grocer,1.00,,2.00'),
      );
      expect(detectProvider(table, [dayFirst, DEBIT_CREDIT_PROFILE])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: DEBIT_CREDIT_PROFILE,
        alternatives: [],
      });
    });
  });

  describe('twoProfilesTie', () => {
    it('asksForAMappingWithBoth', () => {
      const twin = { ...SIGNED_PROFILE, id: 'invented-twin' };
      expect(detectProvider(signedTable, [SIGNED_PROFILE, twin])).toEqual({
        kind: DETECTION_KIND.needsMapping,
        candidates: [SIGNED_PROFILE, twin],
      });
    });
  });

  describe('unmatchedLayout', () => {
    it('asksForAMappingWithNoCandidates', () => {
      const table = unwrapResult(readCsv('When,What,How much\n1,2,3'));
      expect(detectProvider(table, PROFILES)).toEqual({
        kind: DETECTION_KIND.needsMapping,
        candidates: [],
      });
    });
  });

  describe('noProfiles', () => {
    it('asksForAMapping', () => {
      expect(detectProvider(signedTable, [])).toEqual({
        kind: DETECTION_KIND.needsMapping,
        candidates: [],
      });
    });
  });
});

describe('scoreProfile', () => {
  const noHeader: ProviderProfile = {
    ...SIGNED_PROFILE,
    id: 'invented-no-header',
    layout: {
      kind: LAYOUT_KIND.noHeader,
      columns: ['Posted Date', 'Payee', 'Memo', 'Amount', 'Status'],
    },
  };

  describe('noHeaderFileWithReadableDates', () => {
    it('scoresEachColumnPlusOne', () => {
      const table = unwrapResult(
        readCsv('2026-01-02,Cafe,,-1.00,Posted\n2026-01-03,Shop,,-2.00,Posted'),
      );
      expect(scoreProfile(table, noHeader)).toBe(6);
    });
  });

  describe('rowsWithNoDate', () => {
    it('stillCountsTheDatePoint', () => {
      const withEmpty = unwrapResult(
        readCsv(
          `${SIGNED_CSV.split('\n')[0] ?? ''}\n,Cafe,,-1.00,Pending\n2026-01-03,Shop,,-2.00,Posted`,
        ),
      );
      expect(scoreProfile(withEmpty, SIGNED_PROFILE)).toBe(
        scoreProfile(signedTable, SIGNED_PROFILE),
      );
    });
  });

  describe('noHeaderProfileOnAFileWithAHeader', () => {
    it('returnsNull', () => {
      expect(scoreProfile(signedTable, noHeader)).toBeNull();
    });
  });

  describe('noHeaderProfileWithOtherColumnCount', () => {
    it('returnsNull', () => {
      expect(
        scoreProfile(
          unwrapResult(readCsv('2026-01-02,Cafe,-1.00\n2026-01-03,Shop,-2.00')),
          noHeader,
        ),
      ).toBeNull();
    });
  });

  describe('markerInPreamble', () => {
    it('addsAPoint', () => {
      const marked = {
        ...DEBIT_CREDIT_PROFILE,
        layout: { ...DEBIT_CREDIT_LAYOUT, firstLineMarker: 'invented bank' },
      };
      expect(scoreProfile(debitCreditTable, marked)).toBe(
        (scoreProfile(debitCreditTable, DEBIT_CREDIT_PROFILE) ?? 0) + 1,
      );
    });
  });

  describe('markerMissing', () => {
    it('returnsNull', () => {
      const marked = {
        ...SIGNED_PROFILE,
        layout: { ...SIGNED_LAYOUT, firstLineMarker: 'invented bank' },
      };
      expect(scoreProfile(signedTable, marked)).toBeNull();
    });
  });

  describe('headerMissing', () => {
    it('returnsNull', () => {
      expect(scoreProfile(signedTable, DEBIT_CREDIT_PROFILE)).toBeNull();
    });
  });
});
