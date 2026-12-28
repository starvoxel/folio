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
  copyProfile,
  DATE_FORMAT,
  LAYOUT_KIND,
  MONEY_OUT_SIGN,
  PROFILE_FORMAT_VERSION,
  providerProfileSchema,
  type ProviderProfile,
} from '../../packages/core/src/modules/household/import/provider-profile.js';

/** A signed-amount layout with a status column marking pending rows. */
export const SIGNED_PROFILE: ProviderProfile = providerProfileSchema.parse({
  version: PROFILE_FORMAT_VERSION,
  id: 'invented-signed',
  name: 'Invented signed bank',
  layout: {
    kind: LAYOUT_KIND.header,
    headers: ['Posted Date', 'Payee', 'Memo', 'Amount', 'Status'],
  },
  columns: {
    date: { column: 'Posted Date', format: DATE_FORMAT.isoDate },
    description: ['Payee', 'Memo'],
    amount: { kind: AMOUNT_KIND.signed, column: 'Amount', moneyOut: MONEY_OUT_SIGN.negative },
  },
  pending: { column: 'Status', values: ['Pending'] },
});

/** The household's own copy of `SIGNED_PROFILE`. */
export const OWN_PROFILE: ProviderProfile = copyProfile(
  SIGNED_PROFILE,
  'My bank',
  () => 'cccccccc-0000-4000-8000-000000000001',
);

/** A debit and credit layout with a balance column and month-first dates. */
export const DEBIT_CREDIT_PROFILE: ProviderProfile = providerProfileSchema.parse({
  version: PROFILE_FORMAT_VERSION,
  id: 'invented-debit-credit',
  name: 'Invented debit and credit bank',
  layout: {
    kind: LAYOUT_KIND.header,
    headers: ['Date', 'Transaction', 'Withdrawals', 'Deposits', 'Balance'],
  },
  columns: {
    date: { column: 'Date', format: DATE_FORMAT.slashMonthFirst },
    description: ['Transaction'],
    amount: { kind: AMOUNT_KIND.debitCredit, debit: 'Withdrawals', credit: 'Deposits' },
    balance: 'Balance',
  },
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
