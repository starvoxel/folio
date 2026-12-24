// ------------------------------
// file-status.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { SAVE_STATUS } from '../session/budget-document.js';
import { FILE_STATUS_TEXT, fileStatus } from './file-status.js';
import { SAVE_STATUS_TEXT } from './save-text.js';

describe('fileStatus', () => {
  describe('noFileOpen', () => {
    it('saysNoneIsOpenAndReportsNoSaveState', () => {
      expect(fileStatus(null, null)).toEqual({ title: FILE_STATUS_TEXT.noFile, status: null });
    });
  });

  describe('aCleanFile', () => {
    it('showsTheFileNameAsSaved', () => {
      expect(fileStatus('Plan.folio', SAVE_STATUS.saved)).toEqual({
        title: 'Plan.folio',
        status: SAVE_STATUS_TEXT.saved,
      });
    });
  });

  describe('aFileWithChanges', () => {
    it('showsTheFileNameWithUnsavedChanges', () => {
      expect(fileStatus('Plan.folio', SAVE_STATUS.unsaved).status).toBe(SAVE_STATUS_TEXT.unsaved);
    });
  });

  describe('aSaveThatFailed', () => {
    it('saysNotSaved', () => {
      expect(fileStatus('Plan.folio', SAVE_STATUS.failed).status).toBe(SAVE_STATUS_TEXT.failed);
    });
  });
});
