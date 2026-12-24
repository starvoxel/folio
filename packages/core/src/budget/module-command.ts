// ------------------------------
// module-command.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands and refusal codes of every module, from what each adds to `module-types.ts`; the
 * shared core imports no module (AD-2).
 */

import type { Planners } from '../commands/planner.js';
import type { ModuleCommands, ModuleFailures } from '../module-host/module-types.js';

/** Every module's commands. */
export type ModuleCommand = ModuleCommands[keyof ModuleCommands];

/** Every refusal code only a module's commands give. */
export type ModuleFailureCode = ModuleFailures[keyof ModuleFailures];

/** The planning functions of the modules' commands; a module registers the ones it owns. */
export type ModulePlanners = Planners<ModuleCommand, ModuleFailureCode>;
