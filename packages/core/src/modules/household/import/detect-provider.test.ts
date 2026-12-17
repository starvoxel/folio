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
  SIGNED_CSV,
  SIGNED_PROFILE,
} from '../../../../../../tests/support/csv-import-profiles.js';
import { readCsv } from './csv-reader.js';
import { DETECTION_KIND, detectProvider, scoreProfile } from './detect-provider.js';
import { DATE_FORMAT, type ProviderProfile } from './provider-profile.js';

const PROFILES = [SIGNED_PROFILE, DEBIT_CREDIT_PROFILE];
const signedTable = unwrapResult(readCsv(SIGNED_CSV));
const debitCreditTable = unwrapResult(readCsv(DEBIT_CREDIT_CSV));

/** The signed profile with one detection header fewer, so it fits the same files less well. */
const LOOSER_PROFILE: ProviderProfile = {
  ...SIGNED_PROFILE,
  id: 'invented-looser',
  detect: { headers: ['Posted Date', 'Payee', 'Memo', 'Amount'] },
  pending: undefined,
};

describe('detectProvider', () => {
  describe('signedFile', () => {
    it('matchesTheSignedProfile', () => {
      expect(detectProvider(signedTable, PROFILES)).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
      });
    });
  });

  describe('debitCreditFile', () => {
    it('matchesTheDebitCreditProfile', () => {
      expect(detectProvider(debitCreditTable, PROFILES)).toEqual({
        kind: DETECTION_KIND.matched,
        profile: DEBIT_CREDIT_PROFILE,
      });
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
      });
    });
  });

  describe('moreSpecificProfileFits', () => {
    it('matchesTheMoreSpecificProfile', () => {
      expect(detectProvider(signedTable, [LOOSER_PROFILE, SIGNED_PROFILE])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
      });
    });
  });

  describe('sameHeadersInAnotherOrder', () => {
    it('matchesTheProfileWithThatOrder', () => {
      const reordered: ProviderProfile = {
        ...SIGNED_PROFILE,
        id: 'invented-reordered',
        detect: { headers: ['Amount', 'Posted Date', 'Payee', 'Memo', 'Status'] },
      };
      expect(detectProvider(signedTable, [reordered, SIGNED_PROFILE])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: SIGNED_PROFILE,
      });
    });
  });

  describe('sameHeadersAnotherDateFormat', () => {
    it('matchesTheProfileWhoseDatesRead', () => {
      const dayFirst: ProviderProfile = {
        ...DEBIT_CREDIT_PROFILE,
        id: 'invented-day-first',
        dateFormat: DATE_FORMAT.slashDayFirst,
      };
      const table = unwrapResult(
        readCsv('Date,Transaction,Withdrawals,Deposits,Balance\n01/25/2026,Grocer,1.00,,2.00'),
      );
      expect(detectProvider(table, [dayFirst, DEBIT_CREDIT_PROFILE])).toEqual({
        kind: DETECTION_KIND.matched,
        profile: DEBIT_CREDIT_PROFILE,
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
  describe('markerInPreamble', () => {
    it('addsAPoint', () => {
      const marked = {
        ...DEBIT_CREDIT_PROFILE,
        detect: { ...DEBIT_CREDIT_PROFILE.detect, firstLineMarker: 'invented bank' },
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
        detect: { ...SIGNED_PROFILE.detect, firstLineMarker: 'invented bank' },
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
