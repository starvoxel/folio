// ------------------------------
// bundled-profiles.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The provider profiles that ship with Folio (AD-11): one JSON file each in `profiles/`, checked
 * by the same schema as a profile a person makes, so adding a provider needs no code.
 */

import ctfs from './profiles/ctfs.json' with { type: 'json' };
import eqBank from './profiles/eq-bank.json' with { type: 'json' };
import rbc from './profiles/rbc.json' with { type: 'json' };
import td from './profiles/td.json' with { type: 'json' };
import { providerProfileSchema, type ProviderProfile } from './provider-profile.js';

/** The ids of the bundled profiles, which an account's provider setting names. */
export const BUNDLED_PROFILE_ID = {
  ctfs: 'ctfs',
  eqBank: 'eq-bank',
  rbc: 'rbc',
  td: 'td',
} as const;

const BUNDLED_PROFILE_DATA: readonly unknown[] = [ctfs, eqBank, rbc, td];

/**
 * The bundled profiles, validated when the module loads, so a malformed file fails every test run
 * rather than an import.
 */
export const BUNDLED_PROFILES: readonly ProviderProfile[] = BUNDLED_PROFILE_DATA.map((data) =>
  providerProfileSchema.parse(data),
);
