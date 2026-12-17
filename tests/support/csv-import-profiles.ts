// ------------------------------
// csv-import-profiles.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Invented provider profiles for the CSV import unit tests. No real provider's layout. */

import {
  AMOUNT_KIND,
  DATE_FORMAT,
  MONEY_OUT_SIGN,
  providerProfileSchema,
  type ProviderProfile,
} from '../../packages/core/src/modules/household/import/provider-profile.js';

/** A signed-amount layout with a status column marking pending rows. */
export const SIGNED_PROFILE: ProviderProfile = providerProfileSchema.parse({
  id: 'invented-signed',
  name: 'Invented signed bank',
  detect: { headers: ['Posted Date', 'Payee', 'Memo', 'Amount', 'Status'] },
  columns: {
    date: 'Posted Date',
    description: ['Payee', 'Memo'],
    amount: { kind: AMOUNT_KIND.signed, column: 'Amount', moneyOut: MONEY_OUT_SIGN.negative },
  },
  dateFormat: DATE_FORMAT.isoDate,
  pending: { column: 'Status', values: ['Pending'] },
});

/** A debit and credit layout with a balance column and month-first dates. */
export const DEBIT_CREDIT_PROFILE: ProviderProfile = providerProfileSchema.parse({
  id: 'invented-debit-credit',
  name: 'Invented debit and credit bank',
  detect: { headers: ['Date', 'Transaction', 'Withdrawals', 'Deposits', 'Balance'] },
  columns: {
    date: 'Date',
    description: ['Transaction'],
    amount: { kind: AMOUNT_KIND.debitCredit, debit: 'Withdrawals', credit: 'Deposits' },
    balance: 'Balance',
  },
  dateFormat: DATE_FORMAT.slashMonthFirst,
});

/** A file in the signed layout: one pending row, and money out written negative. */
export const SIGNED_CSV = [
  'Posted Date,Payee,Memo,Amount,Status',
  '2026-01-02,Corner Cafe,Card 1,-4.50,Posted',
  '2026-01-03,Employer,,"1,200.00",Posted',
  '2026-01-04,Bookshop,,-12.00,Pending',
].join('\n');

/** A file in the debit and credit layout, with a preamble line. */
export const DEBIT_CREDIT_CSV = [
  'Invented Bank chequing export',
  'Date,Transaction,Withdrawals,Deposits,Balance',
  '01/05/2026,Grocer,25.10,,974.90',
  '1/6/2026,Refund,,5.00,979.90',
].join('\n');
