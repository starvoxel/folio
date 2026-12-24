// ------------------------------
// command-kind.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The kinds of the shared core's commands, apart from their types so the module registry can read them. */

/** The kinds of the shared core's commands; each module lists its own beside their planners. */
export const COMMAND_KIND = {
  addAccount: 'addAccount',
  updateAccount: 'updateAccount',
  archiveAccount: 'archiveAccount',
  unarchiveAccount: 'unarchiveAccount',
  deleteAccount: 'deleteAccount',
  setStartingBalance: 'setStartingBalance',
  dateStartingBalance: 'dateStartingBalance',
  enableModule: 'enableModule',
  disableModule: 'disableModule',
  completeSetupStep: 'completeSetupStep',
  addObservation: 'addObservation',
  removeObservation: 'removeObservation',
} as const;
