// ------------------------------
// module-command.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands and refusal codes of every module this app ships; a new module joins both unions. Here because
 * `budget` is where the modules are composed; the shared core imports no module (AD-2).
 */

import type { Planners } from '../commands/planner.js';
import type { HouseholdCommand, HouseholdFailureCode } from '../modules/household/commands.js';

/** Every module's commands. */
export type ModuleCommand = HouseholdCommand;

/** Every refusal code only a module's commands give. */
export type ModuleFailureCode = HouseholdFailureCode;

/** The planning functions of the modules' commands; a module registers the ones it owns. */
export type ModulePlanners = Planners<ModuleCommand, ModuleFailureCode>;
