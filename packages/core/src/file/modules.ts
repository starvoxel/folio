// ------------------------------
// modules.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The optional modules this app knows by name and what support it has for each (AD-2). */

import type { MigrationStep } from './migrations.js';

/** The optional modules this app knows (AD-2); the shared core is `SHARED_MODULE`. */
export const MODULE = {
  household: 'household',
  networth: 'networth',
} as const;

/** What this app can read of one module. */
export interface ModuleSupport {
  /** The newest version of the module this app reads and writes. */
  readonly version: number;
  /** Upgrades from older versions of this module only. */
  readonly migrations: readonly MigrationStep[];
}

/**
 * The modules this app knows. A file's module that is not here, or is newer than its version here,
 * is carried unread. Each module has its own chain, empty while its format is a draft.
 */
export const KNOWN_MODULES: Readonly<Record<string, ModuleSupport>> = {
  [MODULE.household]: { version: 1, migrations: [] },
  [MODULE.networth]: { version: 1, migrations: [] },
};
