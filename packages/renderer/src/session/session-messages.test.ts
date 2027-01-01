// ------------------------------
// session-messages.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import type { FileRef } from '@folio/host-api';

import type { OpenFailure } from './file-session.js';
import {
  describeCreateFailure,
  describeOpenFailure,
  describeSaveFailure,
} from './session-messages.js';
import { DECODE_FAILURE_CODE } from '@folio/core';
import { CREATE_FAILURE_KIND, OPEN_FAILURE_KIND, SAVE_FAILURE_KIND } from './file-session.js';

const backup: FileRef = { path: '/backups/a.folio', name: 'a.folio' };

describe('describeOpenFailure', () => {
  describe('aFileHeldByALiveHolder', () => {
    it('namesTheHolderAndOffersNothing', () => {
      const message = describeOpenFailure({
        kind: OPEN_FAILURE_KIND.locked,
        holder: 'LAPTOP',
        stale: false,
      });
      expect(message.message).toContain('LAPTOP');
      expect([message.offerBackup, message.offerTakeOver]).toEqual([false, false]);
    });
  });

  describe('aStaleLock', () => {
    it('offersTakeOver', () => {
      const message = describeOpenFailure({
        kind: OPEN_FAILURE_KIND.locked,
        holder: 'LAPTOP',
        stale: true,
      });
      expect(message.offerTakeOver).toBe(true);
    });
  });

  describe('aDamagedFileWithABackup', () => {
    it('offersTheBackup', () => {
      const failure: OpenFailure = {
        kind: OPEN_FAILURE_KIND.invalidFile,
        failure: { code: DECODE_FAILURE_CODE.checksumMismatch, part: 'shared/accounts' },
        backup,
      };
      expect(describeOpenFailure(failure)).toMatchObject({
        title: 'This file is damaged',
        offerBackup: true,
      });
    });
  });

  describe('aDamagedFileWithNoBackup', () => {
    it('saysThereIsNoBackup', () => {
      const failure: OpenFailure = {
        kind: OPEN_FAILURE_KIND.invalidFile,
        failure: { code: DECODE_FAILURE_CODE.notAZip },
        backup: null,
      };
      const message = describeOpenFailure(failure);
      expect(message.offerBackup).toBe(false);
      expect(message.message).toContain('no backup');
    });
  });

  describe('aNewerFormat', () => {
    it('asksForAnUpdateAndOffersNoBackup', () => {
      const message = describeOpenFailure({
        kind: OPEN_FAILURE_KIND.invalidFile,
        failure: { code: DECODE_FAILURE_CODE.newerFormat, formatVersion: 9 },
        backup: null,
      });
      expect(message.title).toBe('This file needs a newer Folio');
      expect(message.offerBackup).toBe(false);
    });
  });

  describe('aMissingOrUnreadableFile', () => {
    it('hasItsOwnTitle', () => {
      expect(describeOpenFailure({ kind: OPEN_FAILURE_KIND.notFound }).title).toBe(
        'File not found',
      );
      expect(describeOpenFailure({ kind: OPEN_FAILURE_KIND.unreadable }).title).toBe(
        'The file could not be read',
      );
    });
  });

  describe('everyFailure', () => {
    it('repeatsNothingFromTheFileInTheText', () => {
      const failure: OpenFailure = {
        kind: OPEN_FAILURE_KIND.invalidFile,
        failure: {
          code: DECODE_FAILURE_CODE.schemaInvalid,
          part: 'shared/accounts',
          issues: [{ path: '0.name', message: 'SecretMerchant' }],
        },
        backup,
      };
      expect(JSON.stringify(describeOpenFailure(failure))).not.toContain('SecretMerchant');
      expect(JSON.stringify(describeOpenFailure(failure))).not.toContain('accounts');
    });
  });
});

describe('describeCreateFailure', () => {
  describe('aCancel', () => {
    it('hasNoMessage', () => {
      expect(describeCreateFailure({ kind: CREATE_FAILURE_KIND.cancelled })).toBeNull();
    });
  });

  describe('aLockedOrFailedCreate', () => {
    it('hasAMessage', () => {
      expect(
        describeCreateFailure({ kind: CREATE_FAILURE_KIND.locked, holder: 'PC', stale: false })
          ?.title,
      ).toBe('That file is in use');
      expect(describeCreateFailure({ kind: CREATE_FAILURE_KIND.writeFailed })?.title).toBe(
        'The file could not be created',
      );
    });
  });
});

describe('describeSaveFailure', () => {
  describe('everyKind', () => {
    it('saysNothingWasSaved', () => {
      for (const kind of ['changedOnDisk', 'fileGone', 'failed'] as const) {
        const text = describeSaveFailure({ kind }).message.toLowerCase();
        expect(text).toMatch(/nothing/u);
      }
      expect(describeSaveFailure({ kind: SAVE_FAILURE_KIND.noFile }).title).toBe('Nothing to save');
    });
  });
});
