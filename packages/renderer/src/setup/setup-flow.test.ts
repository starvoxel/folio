// ------------------------------
// setup-flow.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { err, ok } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { SETUP_FAILURE_KIND } from '../session/document-controller.js';
import { CREATE_FAILURE_KIND, SAVE_FAILURE_KIND } from '../session/file-session.js';
import {
  openSetup,
  settleCreating,
  settleThrown,
  SETUP_CLOSED,
  SETUP_EXIT,
  SETUP_FLOW_KIND,
  startCreating,
  type SetupFlow,
} from './setup-flow.js';

const EDITING: SetupFlow = { kind: SETUP_FLOW_KIND.editing, error: null, fileUnsaved: false };
const CREATING: SetupFlow = { kind: SETUP_FLOW_KIND.creating, fileUnsaved: false };
const CANCELLED = err({
  kind: SETUP_FAILURE_KIND.create,
  failure: { kind: CREATE_FAILURE_KIND.cancelled },
});
const SAVE_FAILED = err({
  kind: SETUP_FAILURE_KIND.save,
  failure: { kind: SAVE_FAILURE_KIND.changedOnDisk },
});

describe('openSetup', () => {
  describe('closed', () => {
    it('startsEditingWithNoErrorAndNoFile', () => {
      expect(openSetup(SETUP_CLOSED)).toEqual(EDITING);
    });
  });

  describe('alreadyOpen', () => {
    it('changesNothing', () => {
      expect(openSetup(CREATING)).toBe(CREATING);
    });
  });
});

describe('startCreating', () => {
  describe('editingAfterAFailedSave', () => {
    it('keepsTheUnsavedFile', () => {
      expect(startCreating({ ...EDITING, fileUnsaved: true })).toEqual({
        kind: SETUP_FLOW_KIND.creating,
        fileUnsaved: true,
      });
    });
  });

  describe('alreadyCreating', () => {
    it('changesNothing', () => {
      expect(startCreating(CREATING)).toBe(CREATING);
    });
  });
});

describe('settleCreating', () => {
  describe('aMadeFile', () => {
    it('closesTheDialog', () => {
      expect(settleCreating(CREATING, ok({ fileName: 'A.folio' }), SETUP_EXIT.finish)).toBe(
        SETUP_CLOSED,
      );
    });
  });

  describe('aCancelledLocationAfterClose', () => {
    it('closesTheDialog', () => {
      expect(settleCreating(CREATING, CANCELLED, SETUP_EXIT.close)).toBe(SETUP_CLOSED);
    });
  });

  describe('aCancelledLocationAfterFinish', () => {
    it('keepsEditingWithNoError', () => {
      expect(settleCreating(CREATING, CANCELLED, SETUP_EXIT.finish)).toEqual(EDITING);
    });
  });

  describe('aFailedSave', () => {
    it('keepsEditingWithTheReasonAndTheUnsavedFile', () => {
      const next = settleCreating(CREATING, SAVE_FAILED, SETUP_EXIT.finish);
      expect(next).toEqual({
        kind: SETUP_FLOW_KIND.editing,
        error: expect.stringContaining('The file changed on disk') as unknown,
        fileUnsaved: true,
      });
    });
  });

  describe('notCreating', () => {
    it('changesNothing', () => {
      expect(settleCreating(EDITING, CANCELLED, SETUP_EXIT.close)).toBe(EDITING);
    });
  });
});

describe('settleThrown', () => {
  describe('creatingAfterAFailedSave', () => {
    it('keepsEditingWithTheMessageAndTheUnsavedFile', () => {
      expect(settleThrown({ ...CREATING, fileUnsaved: true }, 'Broke')).toEqual({
        kind: SETUP_FLOW_KIND.editing,
        error: 'Broke',
        fileUnsaved: true,
      });
    });
  });

  describe('notCreating', () => {
    it('changesNothing', () => {
      expect(settleThrown(SETUP_CLOSED, 'Broke')).toBe(SETUP_CLOSED);
    });
  });
});
