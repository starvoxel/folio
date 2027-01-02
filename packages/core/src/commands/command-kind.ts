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

/** What every command kind looks like, a module's too, so the log can check one it does not know. */
export const COMMAND_KIND_PATTERN = /^[a-z][A-Za-z]{0,39}$/u;
