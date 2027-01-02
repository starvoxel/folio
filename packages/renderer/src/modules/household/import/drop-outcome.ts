// ------------------------------
// drop-outcome.ts
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What dropping files on the window does now, so the drop overlay never promises an import. */

import { isDialogOpen, type AppState } from '../../../app/app-state.js';
import { importRequestOf } from './import-request.js';

/** The outcomes of a drop. */
export const DROP_OUTCOME = {
  import: 'import',
  noBudget: 'noBudget',
  busy: 'busy',
} as const;

/** One of the values of `DROP_OUTCOME`. */
export type DropOutcome = (typeof DROP_OUTCOME)[keyof typeof DROP_OUTCOME];

/**
 * Tell what a drop would do. It agrees with `openImport`; an open import dialog takes files itself.
 * @param state - The current state.
 * @returns The outcome.
 */
export function dropOutcome(state: AppState): DropOutcome {
  if (importRequestOf(state) !== null) {
    return DROP_OUTCOME.import;
  }
  if (isDialogOpen(state)) {
    return DROP_OUTCOME.busy;
  }
  return state.fileName === null ? DROP_OUTCOME.noBudget : DROP_OUTCOME.import;
}
