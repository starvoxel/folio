// ------------------------------
// bundled-profiles.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The provider profiles that ship with Folio (AD-11): every JSON file in `profiles/`, found at build
 * time, so adding a provider is adding a file.
 */

import type { HouseholdPreferences } from '../household-preferences.js';
import { loadProfileFiles } from './profile-files.js';
import type { ProviderProfile } from './provider-profile.js';

// Vite gathers the folder when it bundles (and Vitest when it runs), so no list is kept by hand.
const PROFILE_JSON = import.meta.glob<unknown>('./profiles/*.json', {
  eager: true,
  import: 'default',
});

const loaded = loadProfileFiles(
  Object.entries(PROFILE_JSON).map(([name, data]) => ({ name, data })),
);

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
