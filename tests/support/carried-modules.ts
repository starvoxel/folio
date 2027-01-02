// ------------------------------
// carried-modules.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Modules this build cannot read, as a file would hold them. */

import { strToU8 } from 'fflate';

import type { CarriedModules } from '../../packages/core/src/file/modules.js';

/**
 * @param name - The module's name.
 * @param ids - The ids its data mentions.
 * @returns The one carried module.
 */
export function carriedMentioning(name: string, ...ids: readonly string[]): CarriedModules {
  const bytes = strToU8(JSON.stringify(ids));
  return {
    [name]: {
      version: 4,
      parts: [{ name: 'beds', file: `${name}/beds.json`, kind: 'json', bytes }],
    },
  };
}
