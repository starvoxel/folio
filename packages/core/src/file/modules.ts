// ------------------------------
// modules.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What support the app has for one module's parts (AD-2). */

import type { MigrationStep } from './migrations.js';

/** What this app can read of one module. */
export interface ModuleSupport {
  /** The newest version of the module this app reads and writes. */
  readonly version: number;
  /** Upgrades from older versions of this module only. */
  readonly migrations: readonly MigrationStep[];
}
