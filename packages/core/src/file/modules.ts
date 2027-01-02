// ------------------------------
// modules.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the app can read of a module, and how it keeps one it cannot read (AD-2). */

import type { MigrationStep } from './migrations.js';
import type { PartKind } from './parts.js';

/** What this app can read of one module. */
export interface ModuleSupport {
  /** The newest version of the module this app reads and writes. */
  readonly version: number;
  /** Upgrades from older versions of this module only. */
  readonly migrations: readonly MigrationStep[];
}

/** One file of a carried module, kept as the bytes it had. */
export interface CarriedModulePart {
  readonly name: string;
  readonly file: string;
  readonly kind: PartKind;
  readonly bytes: Uint8Array;
}

/** A module this app cannot read, kept unread so saving writes it back as it was. */
export interface CarriedModule {
  readonly version: number;
  readonly parts: readonly CarriedModulePart[];
}

/** Carried modules by name. */
export type CarriedModules = Readonly<Record<string, CarriedModule>>;
