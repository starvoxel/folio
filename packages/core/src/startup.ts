// ------------------------------
// startup.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The one list of the modules this app starts with (AD-2). A new module adds its line here and
 * registers everything else about itself from its own folder.
 */

import { partsOf, type ModuleRegistry } from './file/module-registry.js';
import type { PartSpec } from './file/parts.js';
import { startModules } from './module-host/module-host.js';
import { householdModule } from './modules/household/register.js';
import { networthModule } from './modules/networth/register.js';

/** The modules this app ships, started. */
export const SHIPPED_REGISTRY: ModuleRegistry = startModules([householdModule, networthModule]);

/** Every part a file can hold: the shared core's and the shipped modules', in the order written. */
export const PART_REGISTRY: readonly PartSpec[] = partsOf(SHIPPED_REGISTRY);
