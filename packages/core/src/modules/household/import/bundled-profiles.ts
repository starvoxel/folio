// ------------------------------
// bundled-profiles.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The provider profiles that ship with Folio (AD-11), as data checked by the same schema as a
 * profile a person makes. Each layout comes from a sample export Jeremy supplied.
 */

import {
  AMOUNT_KIND,
  DATE_FORMAT,
  MONEY_OUT_SIGN,
  providerProfileSchema,
  type ProviderProfile,
} from './provider-profile.js';

/** The ids of the bundled profiles, which an account's provider setting names. */
export const BUNDLED_PROFILE_ID = { eqBank: 'eq-bank' } as const;

const BUNDLED_PROFILE_DATA: readonly unknown[] = [
  {
    id: BUNDLED_PROFILE_ID.eqBank,
    name: 'EQ Bank',
    detect: { headers: ['Transfer date', 'Description', 'Amount', 'Balance'] },
    columns: {
      date: 'Transfer date',
      description: ['Description'],
      amount: { kind: AMOUNT_KIND.signed, column: 'Amount', moneyOut: MONEY_OUT_SIGN.negative },
      balance: 'Balance',
    },
    dateFormat: DATE_FORMAT.isoDate,
  },
];

/**
 * The bundled profiles, validated when the module loads, so a malformed one fails every test run
 * rather than an import.
 */
export const BUNDLED_PROFILES: readonly ProviderProfile[] = BUNDLED_PROFILE_DATA.map((data) =>
  providerProfileSchema.parse(data),
);
