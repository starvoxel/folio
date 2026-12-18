// ------------------------------
// profile-files.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Turns a set of profile files into the profiles detection uses: the bundled folder now, and later
 * a folder a person drops files into. A bad file is reported and skipped, never fatal.
 */

import { parseWithSchema, type ValidationIssue } from '../../../support/schema.js';
import { providerProfileSchema, type ProviderProfile } from './provider-profile.js';

/** One profile file: its name, for reporting, and its parsed JSON, not yet trusted. */
export interface ProfileFile {
  readonly name: string;
  readonly data: unknown;
}

/** Why a profile file was skipped. */
export const PROFILE_FILE_PROBLEM = { invalid: 'invalid', duplicateId: 'duplicateId' } as const;

/** A skipped file. `issues` lists where the schema failed, for an invalid file. */
export interface ProfileFileProblem {
  readonly name: string;
  readonly code: (typeof PROFILE_FILE_PROBLEM)[keyof typeof PROFILE_FILE_PROBLEM];
  readonly issues: readonly ValidationIssue[];
}

/** The profiles that loaded, in file-name order, and the files that did not. */
export interface LoadedProfiles {
  readonly profiles: readonly ProviderProfile[];
  readonly problems: readonly ProfileFileProblem[];
}

/**
 * Validate profile files. Files are taken in name order, so when two share an id the first keeps it
 * whatever order they were found in.
 * @param files - The files.
 * @returns The valid profiles and a problem for each file skipped.
 */
export function loadProfileFiles(files: readonly ProfileFile[]): LoadedProfiles {
  const profiles: ProviderProfile[] = [];
  const problems: ProfileFileProblem[] = [];
  const ids = new Set<string>();
  const sorted = [...files].sort((left, right) =>
    left.name < right.name ? -1 : Number(left.name > right.name),
  );
  for (const { name, data } of sorted) {
    const parsed = parseWithSchema(providerProfileSchema, data);
    if (!parsed.ok) {
      problems.push({ name, code: PROFILE_FILE_PROBLEM.invalid, issues: parsed.error.issues });
    } else if (ids.has(parsed.value.id)) {
      problems.push({ name, code: PROFILE_FILE_PROBLEM.duplicateId, issues: [] });
    } else {
      ids.add(parsed.value.id);
      profiles.push(parsed.value);
    }
  }
  return { profiles, problems };
}
