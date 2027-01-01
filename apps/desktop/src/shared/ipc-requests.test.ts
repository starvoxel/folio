// ------------------------------
// ipc-requests.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { COMMAND_KIND, MAX_MODULES } from '@folio/core';
import {
  FILE_EVENT_KIND,
  LOGGED_RECORD,
  OPEN_FAILURE_REASON,
  SAVE_REFUSAL_REASON,
  SAVE_TRIGGER,
  PENDING_OUTCOME,
  PENDING_REFUSAL_REASON,
  RULE_SKIP_REASON,
  TRANSFER_REFUSAL_REASON,
} from '@folio/host-api';

import {
  knownValue,
  parseBackUpRequest,
  parseFileEvent,
  parseFileRef,
  parseLockRequest,
  parseMenuPath,
  parseOpenDialogOptions,
  parseSaveDialogOptions,
  parseStamp,
  parseWriteRequest,
} from './ipc-requests.js';

const file = { path: '/data/a.folio', name: 'a.folio' };
const stamp = { modifiedMs: 5, sizeBytes: 3 };

describe('parseFileRef', () => {
  describe('aWellFormedReference', () => {
    it('isReturned', () => {
      expect(parseFileRef(file)).toEqual(file);
    });
  });

  describe('malformedReferences', () => {
    it('areRejected', () => {
      const long = 'x'.repeat(5000);
      for (const bad of [
        null,
        'a',
        [],
        {},
        { path: '', name: 'a' },
        { path: 'a\0b', name: 'a' },
        { path: long, name: 'a' },
        { path: 'a', name: 7 },
      ]) {
        expect(parseFileRef(bad)).toBeNull();
      }
    });
  });
});

describe('parseStamp', () => {
  describe('badNumbers', () => {
    it('areRejected', () => {
      for (const bad of [
        null,
        {},
        { modifiedMs: 'x', sizeBytes: 1 },
        { modifiedMs: 1, sizeBytes: -1 },
        { modifiedMs: 1, sizeBytes: 1.5 },
        { modifiedMs: Number.NaN, sizeBytes: 1 },
      ]) {
        expect(parseStamp(bad)).toBeNull();
      }
      expect(parseStamp(stamp)).toEqual(stamp);
    });
  });
});

describe('parseWriteRequest', () => {
  describe('aNewFileAndAKnownStamp', () => {
    it('acceptsBoth', () => {
      const bytes = new Uint8Array([1]);
      expect(parseWriteRequest({ file, bytes, expected: null })).toEqual({
        file,
        bytes,
        expected: null,
      });
      expect(parseWriteRequest({ file, bytes, expected: stamp })?.expected).toEqual(stamp);
    });
  });

  describe('badParts', () => {
    it('areRejected', () => {
      const bytes = new Uint8Array([1]);
      expect(parseWriteRequest({ file, bytes: [1], expected: null })).toBeNull();
      expect(parseWriteRequest({ file, bytes, expected: 'x' })).toBeNull();
      expect(parseWriteRequest({ file, bytes })).toBeNull();
      expect(parseWriteRequest({ file: 3, bytes, expected: null })).toBeNull();
      expect(parseWriteRequest(null)).toBeNull();
    });
  });
});

describe('parseLockRequest', () => {
  describe('optionsGivenOrNot', () => {
    it('defaultsToNoTakeOver', () => {
      expect(parseLockRequest({ file })).toEqual({ file, options: {} });
      expect(parseLockRequest({ file, options: { takeOverStale: true } })).toEqual({
        file,
        options: { takeOverStale: true },
      });
    });
  });

  describe('badOptions', () => {
    it('areRejected', () => {
      expect(parseLockRequest({ file, options: { takeOverStale: 'yes' } })).toBeNull();
      expect(parseLockRequest({ file, options: 5 })).toBeNull();
      expect(parseLockRequest({ options: {} })).toBeNull();
    });
  });
});

describe('parseBackUpRequest', () => {
  describe('referenceAndBytes', () => {
    it('isAccepted', () => {
      const bytes = new Uint8Array([2]);
      expect(parseBackUpRequest({ file, bytes })).toEqual({ file, bytes });
      expect(parseBackUpRequest({ file, bytes: 'x' })).toBeNull();
    });
  });
});

const PARSERS = [
  ['parseOpenDialogOptions', parseOpenDialogOptions],
  ['parseSaveDialogOptions', parseSaveDialogOptions],
] as const;

describe('fileDialogOptions', () => {
  describe('noOptions', () => {
    it.each(PARSERS)('meansEmptyOptions', (_name, parse) => {
      expect(parse(undefined)).toEqual({});
      expect(parse(null)).toEqual({});
      expect(parse({ title: undefined })).toEqual({});
    });
  });

  describe('aTitleAndFilters', () => {
    it.each(PARSERS)('areKept', (_name, parse) => {
      const options = { title: 'Budget', filters: [{ name: 'Budget', extensions: ['folio'] }] };
      expect(parse(options)).toEqual(options);
    });
  });

  describe('badTitlesFiltersAndUnknownOptions', () => {
    it.each(PARSERS)('areRejected', (_name, parse) => {
      for (const bad of [
        'x',
        [],
        { title: 1 },
        { title: 'x'.repeat(201) },
        { filters: 'x' },
        { filters: [{ name: 1, extensions: [] }] },
        { filters: [{ name: 'a', extensions: ['*.folio'] }] },
        { filters: [{ name: 'a', extensions: 'folio' }] },
        { defaultPath: '/data' },
      ]) {
        expect(parse(bad)).toBeNull();
      }
    });
  });
});

describe('parseOpenDialogOptions', () => {
  describe('severalFiles', () => {
    it('isABoolean', () => {
      expect(parseOpenDialogOptions({ multiple: true })).toEqual({ multiple: true });
      expect(parseOpenDialogOptions({ multiple: 'yes' })).toBeNull();
    });
  });

  describe('aSuggestedName', () => {
    it('isRejected', () => {
      expect(parseOpenDialogOptions({ suggestedName: 'a' })).toBeNull();
    });
  });
});

describe('parseSaveDialogOptions', () => {
  describe('aSuggestedName', () => {
    it('losesItsFolder', () => {
      const options = { suggestedName: '../../etc/x.folio' };
      expect(parseSaveDialogOptions(options)).toEqual({ suggestedName: 'x.folio' });
    });

    it('isLeftOutWhenEmptyOrTooLong', () => {
      expect(parseSaveDialogOptions({ suggestedName: 'folder/' })).toEqual({});
      expect(parseSaveDialogOptions({ suggestedName: 'x'.repeat(256) })).toEqual({});
    });

    it('isRejectedWhenNotText', () => {
      expect(parseSaveDialogOptions({ suggestedName: 7 })).toBeNull();
    });
  });

  describe('severalFiles', () => {
    it('isRejected', () => {
      expect(parseSaveDialogOptions({ multiple: true })).toBeNull();
    });
  });
});

describe('parseMenuPath', () => {
  describe('oneToFourLabels', () => {
    it('isAccepted', () => {
      expect(parseMenuPath(['File', 'Save'])).toEqual(['File', 'Save']);
    });
  });

  describe('badInput', () => {
    it('isRejected', () => {
      for (const bad of [
        [],
        ['a', 'b', 'c', 'd', 'e'],
        [1],
        'File',
        null,
        ['x'.repeat(101)],
        [''],
        ['File', ''],
      ]) {
        expect(parseMenuPath(bad)).toBeNull();
      }
    });
  });
});

describe('knownValue', () => {
  describe('aValueOfTheConstant', () => {
    it('returnsIt', () => {
      expect(knownValue(SAVE_TRIGGER, SAVE_TRIGGER.manual)).toBe(SAVE_TRIGGER.manual);
    });
  });

  describe('anythingElse', () => {
    it('returnsNothing', () => {
      expect(['nope', 3, null, undefined].map((value) => knownValue(SAVE_TRIGGER, value))).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
      ]);
    });
  });
});

describe('parseFileEvent', () => {
  describe('theKnownEvents', () => {
    it('areAccepted', () => {
      expect(parseFileEvent({ kind: FILE_EVENT_KIND.created })).toEqual({
        kind: FILE_EVENT_KIND.created,
      });
      expect(
        parseFileEvent({
          kind: FILE_EVENT_KIND.opened,
          damagedLines: 0,
          fromBackup: false,
          modules: [{ name: 'household', version: 1 }],
        }),
      ).toEqual({
        kind: FILE_EVENT_KIND.opened,
        damagedLines: 0,
        fromBackup: false,
        modules: [{ name: 'household', version: 1 }],
      });
      expect(
        parseFileEvent({ kind: FILE_EVENT_KIND.moduleCarried, name: 'garden', version: 3 }),
      ).toEqual({ kind: FILE_EVENT_KIND.moduleCarried, name: 'garden', version: 3 });
      expect(
        parseFileEvent({ kind: FILE_EVENT_KIND.openFailed, reason: OPEN_FAILURE_REASON.locked }),
      ).toEqual({
        kind: FILE_EVENT_KIND.openFailed,
        reason: OPEN_FAILURE_REASON.locked,
      });
      expect(parseFileEvent({ kind: FILE_EVENT_KIND.saved, trigger: SAVE_TRIGGER.close })).toEqual({
        kind: FILE_EVENT_KIND.saved,
        trigger: SAVE_TRIGGER.close,
      });
      const refusedSave = {
        kind: FILE_EVENT_KIND.saveRefused,
        trigger: SAVE_TRIGGER.autosave,
        reason: SAVE_REFUSAL_REASON.failed,
      };
      expect(parseFileEvent(refusedSave)).toEqual(refusedSave);
      const matched = {
        kind: FILE_EVENT_KIND.transfersMatched,
        suggested: 2,
        locked: 0,
        milliseconds: 12,
      };
      expect(parseFileEvent({ ...matched, note: 'my secret note' })).toEqual(matched);
      expect(parseFileEvent({ ...matched, suggested: '$20.00' })).toBeNull();
      const failed = { kind: FILE_EVENT_KIND.transferMatchFailed };
      expect(parseFileEvent(failed)).toEqual(failed);
      const refusedPair = {
        kind: FILE_EVENT_KIND.transferRefused,
        reason: TRANSFER_REFUSAL_REASON.monthLocked,
      };
      expect(parseFileEvent(refusedPair)).toEqual(refusedPair);
      expect(parseFileEvent({ ...refusedPair, reason: 'my secret note' })).toBeNull();
      const ran = { kind: FILE_EVENT_KIND.rulesRun, rows: 40, categorized: 31, milliseconds: 2 };
      expect(parseFileEvent({ ...ran, text: 'my secret shop' })).toEqual(ran);
      expect(parseFileEvent({ ...ran, rows: '$20.00' })).toBeNull();
      const notRun = { kind: FILE_EVENT_KIND.rulesRunFailed };
      expect(parseFileEvent(notRun)).toEqual(notRun);
      const skipped = {
        kind: FILE_EVENT_KIND.ruleSkipped,
        id: '4e000000-0000-4000-8000-000000000001',
        reason: RULE_SKIP_REASON.tooLong,
      };
      expect(parseFileEvent({ ...skipped, pattern: 'my secret shop' })).toEqual(skipped);
      expect(parseFileEvent({ ...skipped, id: 'my secret shop' })).toBeNull();
      expect(parseFileEvent({ ...skipped, reason: 'my secret shop' })).toBeNull();
    });

    it('readsWhatHappenedToPendingTransactions', () => {
      const imported = {
        kind: FILE_EVENT_KIND.pendingImported,
        added: 2,
        replaced: 1,
        cleared: 3,
        leftOut: 0,
      };
      expect(parseFileEvent({ ...imported, note: 'my secret note' })).toEqual(imported);
      expect(parseFileEvent({ ...imported, leftOut: '$20.00' })).toBeNull();
      expect(parseFileEvent({ ...imported, cleared: 'my secret note' })).toBeNull();
      const settled = { kind: FILE_EVENT_KIND.pendingSettled, outcome: PENDING_OUTCOME.removed };
      expect(parseFileEvent(settled)).toEqual(settled);
      expect(parseFileEvent({ ...settled, outcome: 'my secret note' })).toBeNull();
      const refused = {
        kind: FILE_EVENT_KIND.pendingRefused,
        reason: PENDING_REFUSAL_REASON.notPending,
      };
      expect(parseFileEvent(refused)).toEqual(refused);
      expect(parseFileEvent({ ...refused, reason: 'my secret note' })).toBeNull();
    });
  });

  describe('anythingElse', () => {
    it('isRefusedAndExtraFieldsAreDropped', () => {
      expect(parseFileEvent(null)).toBeNull();
      expect(parseFileEvent({ kind: 'other' })).toBeNull();
      expect(
        parseFileEvent({ kind: FILE_EVENT_KIND.openFailed, reason: 'my secret note' }),
      ).toBeNull();
      const refused = {
        kind: FILE_EVENT_KIND.referenceRefused,
        record: LOGGED_RECORD.account,
        id: 'aaaaaaaa-0000-4000-8000-000000000001',
        module: 'garden',
      };
      expect(parseFileEvent(refused)).toEqual(refused);
      expect(parseFileEvent({ ...refused, id: 'Acme Corp checking' })).toBeNull();
      expect(parseFileEvent({ ...refused, module: '../x' })).toBeNull();
      expect(parseFileEvent({ ...refused, record: 'category' })).toBeNull();
      const command = {
        kind: FILE_EVENT_KIND.commandRefused,
        module: 'household',
        command: COMMAND_KIND.enableModule,
      };
      expect(parseFileEvent({ ...command, name: 'my secret note' })).toEqual(command);
      expect(parseFileEvent({ ...command, command: 'my secret note' })).toBeNull();
      expect(parseFileEvent({ ...command, command: 'paid2500' })).toBeNull();
      expect(parseFileEvent({ ...command, module: 'Acme Corp' })).toBeNull();
      const switched = { kind: FILE_EVENT_KIND.moduleSwitched, module: 'household', on: true };
      expect(parseFileEvent({ ...switched, name: 'my secret note' })).toEqual(switched);
      expect(parseFileEvent({ ...switched, module: 'Acme Corp' })).toBeNull();
      expect(parseFileEvent({ ...switched, on: 'my secret note' })).toBeNull();
      const opened = {
        kind: FILE_EVENT_KIND.opened,
        damagedLines: 0,
        fromBackup: false,
        modules: [],
      };
      expect(parseFileEvent({ ...opened, damagedLines: -1 })).toBeNull();
      expect(parseFileEvent({ ...opened, damagedLines: 1.5 })).toBeNull();
      expect(parseFileEvent({ ...opened, fromBackup: 'yes' })).toBeNull();
      expect(parseFileEvent({ ...opened, modules: undefined })).toBeNull();
      expect(
        parseFileEvent({ ...opened, modules: [{ name: 'Acme Corp', version: 1 }] }),
      ).toBeNull();
      expect(parseFileEvent({ ...opened, modules: [{ name: 'garden', version: 0 }] })).toBeNull();
      const tooMany = Array.from({ length: MAX_MODULES + 1 }, () => ({
        name: 'garden',
        version: 1,
      }));
      expect(parseFileEvent({ ...opened, modules: tooMany })).toBeNull();
      expect(
        parseFileEvent({ kind: FILE_EVENT_KIND.moduleCarried, name: '../x', version: 1 }),
      ).toBeNull();
      expect(parseFileEvent({ kind: FILE_EVENT_KIND.saved, trigger: 'Acme Corp' })).toBeNull();
      expect(
        parseFileEvent({
          kind: FILE_EVENT_KIND.saveRefused,
          trigger: SAVE_TRIGGER.manual,
          reason: 'C:/Users/me/budget.folio',
        }),
      ).toBeNull();
      expect(parseFileEvent({ kind: FILE_EVENT_KIND.created, note: 'Acme Corp' })).toEqual({
        kind: FILE_EVENT_KIND.created,
      });
    });
  });
});
