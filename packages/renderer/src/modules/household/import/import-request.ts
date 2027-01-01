// ------------------------------
// import-request.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Opens the import dialog, and tells what it was opened with. */

import type { Id } from '@folio/core';
import type { FileRef } from '@folio/host-api';

import { openModuleDialog, type AppState } from '../../../app/app-state.js';

/** What the import dialog opens with. What it shows is household data, so it is not kept here. */
export interface ImportRequest {
  /** Files chosen already, such as dropped ones; none asks the person to choose. */
  readonly files: readonly FileRef[];
  /** The account to start with (S1.21); null suggests one from the file's provider. */
  readonly accountId: Id<'Account'> | null;
}

declare module '../../../module-host/module-types.js' {
  interface ModuleDialogRequests {
    readonly csvImport: ImportRequest;
  }
}

/** Opens the import dialog with nothing chosen. */
const EMPTY_IMPORT: ImportRequest = { files: [], accountId: null };

/**
 * Open the import dialog over the open budget.
 * @param state - The current state.
 * @param csvImport - The files and account to start with; nothing chosen when omitted.
 * @returns The new state; the same object when no budget is open or another dialog is.
 */
export function openImport(state: AppState, csvImport: ImportRequest = EMPTY_IMPORT): AppState {
  return openModuleDialog(state, { csvImport });
}

/**
 * @param state - The current state.
 * @returns What the import dialog was opened with; null while it is closed.
 */
export function importRequestOf(state: AppState): ImportRequest | null {
  return state.moduleDialog?.csvImport ?? null;
}
