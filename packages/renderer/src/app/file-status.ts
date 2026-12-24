// ------------------------------
// file-status.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the top bar says about the open file: its name, or that none is open, and its save state. */

import type { SaveStatus } from '../session/budget-document.js';
import { SAVE_STATUS_TEXT } from './save-text.js';

/** The fixed texts of the file status; the save states are in `SAVE_STATUS_TEXT`. */
export const FILE_STATUS_TEXT = {
  noFile: 'No budget open',
} as const;

/** The top bar's title and the save state beside it; null when there is nothing to report. */
export interface FileStatus {
  readonly title: string;
  readonly status: string | null;
}

/**
 * Describe the open file for the top bar.
 * @param fileName - The open file's name, or null when none is open.
 * @param saveStatus - What the save indicator shows; null while no budget is open.
 * @returns The title and the save state.
 */
export function fileStatus(fileName: string | null, saveStatus: SaveStatus | null): FileStatus {
  if (fileName === null || saveStatus === null) {
    return { title: fileName ?? FILE_STATUS_TEXT.noFile, status: null };
  }
  return { title: fileName, status: SAVE_STATUS_TEXT[saveStatus] };
}
