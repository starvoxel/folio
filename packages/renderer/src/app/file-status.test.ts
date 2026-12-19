// ------------------------------
// file-status.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { FILE_STATUS_TEXT, fileStatus } from './file-status.js';

describe('fileStatus', () => {
  describe('noFileOpen', () => {
    it('saysNoneIsOpenAndReportsNoSaveState', () => {
      expect(fileStatus(null, false)).toEqual({ title: FILE_STATUS_TEXT.noFile, status: null });
    });
  });

  describe('aCleanFile', () => {
    it('showsTheFileNameAsSaved', () => {
      expect(fileStatus('Plan.folio', false)).toEqual({
        title: 'Plan.folio',
        status: FILE_STATUS_TEXT.saved,
      });
    });
  });

  describe('aFileWithChanges', () => {
    it('showsTheFileNameWithUnsavedChanges', () => {
      expect(fileStatus('Plan.folio', true).status).toBe(FILE_STATUS_TEXT.unsaved);
    });
  });
});
