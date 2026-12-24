// ------------------------------
// save-text.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text of the save indicator, the failed-save notice and the close prompt. */

import { SAVE_STATUS, type SaveStatus } from '../session/budget-document.js';

/** What the save indicator says for each status (H1.6.1). */
export const SAVE_STATUS_TEXT: Readonly<Record<SaveStatus, string>> = {
  [SAVE_STATUS.saved]: 'Saved',
  [SAVE_STATUS.unsaved]: 'Unsaved changes',
  [SAVE_STATUS.saving]: 'Saving…',
  [SAVE_STATUS.failed]: 'Not saved',
};

/** The other fixed texts of saving and closing. */
export const SAVE_TEXT = {
  retry: 'Try again',
  closeTitle: 'Save changes before closing?',
  closeMessage: 'This budget has changes that are not saved yet.',
  closeSave: 'Save',
  closeDiscard: 'Discard changes',
  closeCancel: 'Cancel',
} as const;
