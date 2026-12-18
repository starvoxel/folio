// ------------------------------
// provider-profile.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { parseWithSchema } from '../../../support/schema.js';
import {
  DEBIT_CREDIT_PROFILE,
  SIGNED_PROFILE,
} from '../../../../../../tests/support/csv-import-profiles.js';
import { dateColumnNames, profileColumns, providerProfileSchema } from './provider-profile.js';

describe('providerProfileSchema', () => {
  describe('validProfile', () => {
    it('acceptsIt', () => {
      expect(parseWithSchema(providerProfileSchema, SIGNED_PROFILE)).toEqual({
        ok: true,
        value: SIGNED_PROFILE,
      });
    });
  });

  describe('columnNotInLayout', () => {
    it('returnsAnIssueAtTheLayout', () => {
      const profile = {
        ...SIGNED_PROFILE,
        columns: { ...SIGNED_PROFILE.columns, balance: 'Running Balance' },
      };
      const result = parseWithSchema(providerProfileSchema, profile);
      expect(result.ok || result.error.issues.map((issue) => issue.path)).toEqual(['layout']);
    });
  });

  describe('unknownDateFormat', () => {
    it('refusesIt', () => {
      const profile = {
        ...SIGNED_PROFILE,
        columns: {
          ...SIGNED_PROFILE.columns,
          date: { column: 'Posted Date', format: 'DD.MM.YYYY' },
        },
      };
      expect(parseWithSchema(providerProfileSchema, profile).ok).toBe(false);
    });
  });

  describe('unknownField', () => {
    it('refusesIt', () => {
      const profile = { ...SIGNED_PROFILE, formula: '=1+1' };
      expect(parseWithSchema(providerProfileSchema, profile).ok).toBe(false);
    });
  });

  describe('otherVersion', () => {
    it('refusesIt', () => {
      expect(parseWithSchema(providerProfileSchema, { ...SIGNED_PROFILE, version: 2 }).ok).toBe(
        false,
      );
    });
  });

  describe('emptyInput', () => {
    it('refusesIt', () => {
      expect(parseWithSchema(providerProfileSchema, {}).ok).toBe(false);
    });
  });
});

describe('profileColumns', () => {
  describe('signedProfile', () => {
    it('listsDateDescriptionAmountAndPending', () => {
      expect(profileColumns(SIGNED_PROFILE)).toEqual([
        'Posted Date',
        'Payee',
        'Memo',
        'Amount',
        'Status',
      ]);
    });
  });

  describe('debitCreditProfile', () => {
    it('listsBothAmountColumnsAndBalance', () => {
      expect(profileColumns(DEBIT_CREDIT_PROFILE)).toEqual([
        'Date',
        'Transaction',
        'Withdrawals',
        'Deposits',
        'Balance',
      ]);
    });
  });
});

describe('dateColumnNames', () => {
  describe('singleDate', () => {
    it('returnsTheColumn', () => {
      expect(dateColumnNames({ column: 'Date', format: 'YYYY-MM-DD' })).toEqual(['Date']);
    });
  });

  describe('splitDate', () => {
    it('returnsYearMonthAndDay', () => {
      expect(dateColumnNames({ year: 'Y', month: 'M', day: 'D' })).toEqual(['Y', 'M', 'D']);
    });
  });
});
