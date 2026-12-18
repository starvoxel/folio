// ------------------------------
// column-mapping.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Turns the columns a person maps for an unknown file into a provider profile (I1.4), which then
 * recognises later files with the same layout through normal detection (plan decision 3).
 */

import { parseWithSchema, type ValidationFailure } from '../../../support/schema.js';
import type { Result } from '../../../support/result.js';
import type { CsvTable } from './csv-reader.js';
import { foldHeader } from './header-matching.js';
import {
  LAYOUT_KIND,
  PROFILE_FORMAT_VERSION,
  providerProfileSchema,
  type ProviderProfile,
} from './provider-profile.js';

/** What the person chose: which columns hold what, how dates read and any pending marker. */
export type ColumnMapping = Pick<ProviderProfile, 'columns' | 'pending'>;

/** The name and id the new profile is saved under. */
export type ProfileIdentity = Pick<ProviderProfile, 'id' | 'name'>;

/**
 * Build a profile from a mapping. Its detection headers are every named column of the file, so it
 * only claims files with the same layout.
 * @param table - The file the mapping was made for.
 * @param mapping - The person's choices.
 * @param identity - The new profile's id and name.
 * @returns The profile, or the problems when a mapped column is not in the file.
 */
export function profileFromMapping(
  table: CsvTable,
  mapping: ColumnMapping,
  identity: ProfileIdentity,
): Result<ProviderProfile, ValidationFailure> {
  const seen = new Set<string>();
  const headers = table.header.fields
    .map((cell) => cell.trim())
    .filter((cell) => {
      const folded = foldHeader(cell);
      const isNew = folded !== '' && !seen.has(folded);
      seen.add(folded);
      return isNew;
    });
  return parseWithSchema(providerProfileSchema, {
    version: PROFILE_FORMAT_VERSION,
    ...identity,
    layout: { kind: LAYOUT_KIND.header, headers },
    ...mapping,
  });
}
