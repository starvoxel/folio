// ------------------------------
// module-types.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The types a module adds itself to (AD-2). Each interface is empty here; a module fills in its own
 * entry from its own folder with `declare module`, so nothing in the core lists the modules.
 */

/* eslint-disable @typescript-eslint/no-empty-object-type -- each module adds its own entry */

/** The union of each module's commands, by module name. */
export interface ModuleCommands {}

/** The refusal codes each module's own commands give, by module name. */
export interface ModuleFailures {}

/** The typed fields a module gives the budget model. */
export interface ModuleFields {}

/** What each kind of change part a module adds holds, by the part's kind. */
export interface ModuleChanges {}

/** What a module takes when an account is added, under the module's name. */
export interface ModuleAccountInput {}

/** What a module takes when an account is edited, under the module's name. */
export interface ModuleAccountChanges {}

/** The fields a module's records keep in the audit log (AD-10): money-relevant ones only. */
export interface ModuleAuditFields {}
