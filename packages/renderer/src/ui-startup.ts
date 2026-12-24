// ------------------------------
// ui-startup.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The one list of the modules whose user interface this app starts with. A new module adds its line
 * here and registers everything else from its own folder.
 */

import { startUiModules, type UiRegistry } from './module-host/ui-module-host.js';
import { householdUi } from './modules/household/register.js';
import { networthUi } from './modules/networth/register.js';

/** What the shipped modules add to the user interface. */
export const UI_REGISTRY: UiRegistry = startUiModules([householdUi, networthUi]);
