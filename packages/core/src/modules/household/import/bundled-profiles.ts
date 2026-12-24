// ------------------------------
// bundled-profiles.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The provider profiles that ship with Folio (AD-11): every JSON file in `profiles/`. They are plain
 * imports, so core also loads outside Vite, as the fixtures script does.
 */

import type { HouseholdPreferences } from '../household-preferences.js';
import { loadProfileFiles } from './profile-files.js';
import ctfs from './profiles/ctfs.json' with { type: 'json' };
import eqBank from './profiles/eq-bank.json' with { type: 'json' };
import rbc from './profiles/rbc.json' with { type: 'json' };
import td from './profiles/td.json' with { type: 'json' };
import type { ProviderProfile } from './provider-profile.js';

// A test fails when a file in the folder is missing here.
const loaded = loadProfileFiles([
  { name: 'ctfs.json', data: ctfs },
  { name: 'eq-bank.json', data: eqBank },
  { name: 'rbc.json', data: rbc },
  { name: 'td.json', data: td },
]);

if (loaded.problems.length > 0) {
  // A broken bundled file is a build mistake, so it fails every test run rather than one import.
  throw new Error(
    `Bundled provider profiles failed validation: ${JSON.stringify(loaded.problems)}`,
  );
}

/** The bundled profiles, in file-name order. */
export const BUNDLED_PROFILES: readonly ProviderProfile[] = loaded.profiles;

/**
 * List every profile a household's files are matched with.
 * @param preferences - The household's preferences.
 * @returns The bundled profiles, then its own.
 */
export function profilesOf(
  preferences: Pick<HouseholdPreferences, 'providerProfiles'>,
): readonly ProviderProfile[] {
  return [...BUNDLED_PROFILES, ...preferences.providerProfiles];
}
