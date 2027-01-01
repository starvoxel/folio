// ------------------------------
// module-types.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The types a module adds itself to. Each interface is empty here; a module fills in its own entry
 * from its own folder with `declare module`.
 */

/** What each module holds while a new budget is set up; absent until the person enters something. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- each module adds its own entry
export interface ModuleDrafts {}

/** What the dialog of each module opens with. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- each module adds its own entry
export interface ModuleDialogRequests {}

/** What the one open dialog was opened with, under its own entry; the shell never looks inside. */
export type ModuleDialogRequest = Partial<ModuleDialogRequests>;
