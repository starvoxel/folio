// ------------------------------
// read-statement.test.ts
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
} from '#tests/support/csv-import-profiles.js';
import { readCsv } from './csv-reader.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { MONEY_OUT_SIGN, type ProviderProfile } from './provider-profile.js';
import { STATEMENT_ROW_KIND, readStatement } from './read-statement.js';

const HEADER = 'Posted Date,Payee,Memo,Amount,Status';

/**
 * Read a signed-layout file made of the header and the given rows.
 * @param rows - The data rows, as CSV lines.
 * @param profile - The profile to read with.
 * @returns What `readStatement` returns.
 */
function readSigned(rows: readonly string[], profile: ProviderProfile = SIGNED_PROFILE) {
  return readStatement(unwrapResult(readCsv([HEADER, ...rows].join('\n'))), profile);
}

describe('readStatement', () => {
  describe('aBankCategoryColumn', () => {
    it('isReadAndIsNullWhenEmpty', () => {
      const columns = { ...SIGNED_PROFILE.columns, merchantCategory: 'Category' };
      const lines = [
        `${HEADER},Category`,
        '2026-01-02,Corner Cafe,Card 1,-4.50,Posted, Fast  food ',
        '2026-01-03,Corner Cafe,Card 1,-4.50,Posted,',
      ];
      const table = unwrapResult(readCsv(lines.join('\n')));
      expect(unwrapResult(readStatement(table, { ...SIGNED_PROFILE, columns }))).toMatchObject([
        { merchantCategory: 'Fast  food' },
        { merchantCategory: null },
      ]);
    });
  });

  describe('signedFile', () => {
    it('readsPostedRowsWithMoneyInPositive', () => {
      const result = readStatement(unwrapResult(readCsv(SIGNED_CSV)), SIGNED_PROFILE);
      expect(result.ok && result.value.slice(0, 2)).toEqual([
        {
          kind: STATEMENT_ROW_KIND.posted,
          line: 2,
          raw: '2026-01-02,Corner Cafe,Card 1,-4.50,Posted',
          date: '2026-01-02',
          description: 'Corner Cafe Card 1',
          amount: -450,
          balance: null,
          currency: null,
          merchantCategory: null,
        },
        {
          kind: STATEMENT_ROW_KIND.posted,
          line: 3,
          raw: '2026-01-03,Employer,,"1,200.00",Posted',
          date: '2026-01-03',
          description: 'Employer',
          amount: 120000,
          balance: null,
          currency: null,
          merchantCategory: null,
        },
      ]);
    });

    it('readsThePendingRowLikeAPostedOne', () => {
      const result = readStatement(unwrapResult(readCsv(SIGNED_CSV)), SIGNED_PROFILE);
      expect(result.ok && result.value[2]).toEqual({
        kind: STATEMENT_ROW_KIND.pending,
        line: 4,
        raw: '2026-01-04,Bookshop,,-12.00,Pending',
        date: '2026-01-04',
        description: 'Bookshop',
        merchantCategory: null,
        amount: -1200,
        balance: null,
        currency: null,
      });
    });
  });

  describe('debitCreditFile', () => {
    it('readsAmountsAndBalances', () => {
      const result = readStatement(unwrapResult(readCsv(DEBIT_CREDIT_CSV)), DEBIT_CREDIT_PROFILE);
      expect(
        result.ok &&
          result.value.map(
            (row) => row.kind === STATEMENT_ROW_KIND.posted && [row.date, row.amount, row.balance],
          ),
      ).toEqual([
        ['2026-01-05', -2510, 97490],
        ['2026-01-06', 500, 97990],
      ]);
    });
  });

  describe('positiveMeansOut', () => {
    it('flipsTheSign', () => {
      const profile: ProviderProfile = {
        ...SIGNED_PROFILE,
        columns: {
          ...SIGNED_PROFILE.columns,
          amount: { kind: 'signed', column: 'Amount', moneyOut: MONEY_OUT_SIGN.positive },
        },
      };
      const result = readSigned(['2026-01-02,Cafe,,4.50,Posted'], profile);
      expect(
        result.ok && result.value[0]?.kind === STATEMENT_ROW_KIND.posted && result.value[0].amount,
      ).toBe(-450);
    });
  });

  describe('pendingRowWithBadCells', () => {
    it('stillReadsTheFile', () => {
      const result = readSigned([',Cafe,,-1.00,pending', '2026-01-02,Cafe,,,Pending']);
      expect(result.ok && result.value).toEqual([
        { kind: STATEMENT_ROW_KIND.unread, line: 2 },
        { kind: STATEMENT_ROW_KIND.unread, line: 3 },
      ]);
    });
  });

  describe('pendingRowWithABalance', () => {
    it('leavesTheBalanceUnread', () => {
      const profile: ProviderProfile = {
        ...SIGNED_PROFILE,
        columns: { ...SIGNED_PROFILE.columns, balance: 'Memo' },
      };
      const result = readSigned(['2026-01-02,Cafe,n/a,-1.00,Pending'], profile);
      expect(result.ok && result.value[0]).toMatchObject({
        kind: STATEMENT_ROW_KIND.pending,
        balance: null,
      });
    });
  });

  describe('badDate', () => {
    it('namesTheRowAndColumnOnly', () => {
      expect(readSigned(['2026-01-02,Cafe,,1.00,Posted', '2026-13-02,Cafe,,1.00,Posted'])).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.badDate, row: 3, column: 'Posted Date' },
      });
    });
  });

  describe('threeDecimals', () => {
    it('returnsTooManyDecimals', () => {
      expect(readSigned(['2026-01-02,Cafe,,1.005,Posted'])).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.tooManyDecimals, row: 2, column: 'Amount' },
      });
    });
  });

  describe('emptySignedAmount', () => {
    it('returnsBadAmount', () => {
      expect(readSigned(['2026-01-02,Cafe,,,Posted'])).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.badAmount, row: 2, column: 'Amount' },
      });
    });
  });

  describe('debitAndCreditEmpty', () => {
    it('returnsNoAmount', () => {
      const table = unwrapResult(
        readCsv('Date,Transaction,Withdrawals,Deposits,Balance\n01/05/2026,Grocer,,,1.00'),
      );
      expect(readStatement(table, DEBIT_CREDIT_PROFILE)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.noAmount, row: 2, column: 'Withdrawals' },
      });
    });
  });

  describe('badBalance', () => {
    it('namesTheBalanceColumn', () => {
      const table = unwrapResult(
        readCsv('Date,Transaction,Withdrawals,Deposits,Balance\n01/05/2026,Grocer,1.00,,abc'),
      );
      expect(readStatement(table, DEBIT_CREDIT_PROFILE)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.badAmount, row: 2, column: 'Balance' },
      });
    });
  });

  describe('columnMissing', () => {
    it('namesTheColumn', () => {
      const table = unwrapResult(readCsv('Posted Date,Payee,Amount\n2026-01-02,Cafe,1.00'));
      expect(readStatement(table, SIGNED_PROFILE)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.columnMissing, row: 1, column: 'Memo' },
      });
    });
  });
});
