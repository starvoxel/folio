// ------------------------------
// file-status.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What the top bar says about the open file: its name, or that none is open, and its save state. */

/** The fixed texts of the file status. */
export const FILE_STATUS_TEXT = {
  noFile: 'No budget open',
  saved: 'Saved',
  unsaved: 'Unsaved changes',
} as const;

/** The top bar's title and the save state beside it; null when there is nothing to report. */
export interface FileStatus {
  readonly title: string;
  readonly status: string | null;
}

/**
 * Describe the open file for the top bar. Nothing is saved on its own yet, so the status never
 * claims an autosave.
 * @param fileName - The open file's name, or null when none is open.
 * @param unsaved - Whether the open budget has changes the file does not have.
 * @returns The title and the save state.
 */
export function fileStatus(fileName: string | null, unsaved: boolean): FileStatus {
  if (fileName === null) {
    return { title: FILE_STATUS_TEXT.noFile, status: null };
  }
  return { title: fileName, status: unsaved ? FILE_STATUS_TEXT.unsaved : FILE_STATUS_TEXT.saved };
}
