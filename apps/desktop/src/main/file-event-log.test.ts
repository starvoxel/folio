// ------------------------------
// file-event-log.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { HOUSEHOLD_MODULE } from '@folio/core';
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
  type FileEvent,
} from '@folio/host-api';

import { FILE_EVENT_LOG, logFileEvent } from './file-event-log.js';
import type { Logger } from './logger.js';

// A name this build does not know: the log must carry any module name, not only the shipped ones.
const UNKNOWN_MODULE = 'garden';

/**
 * @param event - The event to log.
 * @returns The lines the logger received.
 */
function linesFor(event: FileEvent): string[] {
  const lines: string[] = [];
  const note = (level: string) => (message: string, fields?: Record<string, unknown>) => {
    lines.push(`${level} ${message} ${JSON.stringify(fields ?? {})}`);
  };
  const logger: Logger = {
    debug: note('debug'),
    info: note('info'),
    warn: note('warn'),
    error: note('error'),
    logError: note('error'),
  };
  logFileEvent(logger, event);
  return lines;
}

describe('logFileEvent', () => {
  describe('aCreatedFile', () => {
    it('logsFixedTextAtInfo', () => {
      const { level, message } = FILE_EVENT_LOG[FILE_EVENT_KIND.created];
      expect(linesFor({ kind: FILE_EVENT_KIND.created })).toEqual([`${level} ${message} {}`]);
    });
  });

  describe('anOpenedFile', () => {
    it('logsOnlyCountsFlagsAndModuleNamesWithVersions', () => {
      const { level, message } = FILE_EVENT_LOG[FILE_EVENT_KIND.opened];
      expect(
        linesFor({
          kind: FILE_EVENT_KIND.opened,
          damagedLines: 2,
          fromBackup: true,
          modules: [
            { name: HOUSEHOLD_MODULE, version: 1 },
            { name: UNKNOWN_MODULE, version: 3 },
          ],
        }),
      ).toEqual([
        `${level} ${message} {"damagedLines":2,"fromBackup":true,"modules":"household@1,garden@3"}`,
      ]);
    });
  });

  describe('aSearchForTransfers', () => {
    it('logsCountsAndTheTimeAtDebugAndAFailureAtWarn', () => {
      const found = { suggested: 2, locked: 1, milliseconds: 14 };
      const { message } = FILE_EVENT_LOG[FILE_EVENT_KIND.transfersMatched];
      expect(linesFor({ kind: FILE_EVENT_KIND.transfersMatched, ...found })).toEqual([
        `debug ${message} ${JSON.stringify(found)}`,
      ]);
      const failed = FILE_EVENT_LOG[FILE_EVENT_KIND.transferMatchFailed].message;
      expect(linesFor({ kind: FILE_EVENT_KIND.transferMatchFailed })).toEqual([
        `warn ${failed} {}`,
      ]);
    });
  });

  describe('aRunOfTheRules', () => {
    it('logsCountsAndTheTimeAtDebugAndAFailureAtWarn', () => {
      const ran = { rows: 40, categorized: 31, milliseconds: 2 };
      const { message } = FILE_EVENT_LOG[FILE_EVENT_KIND.rulesRun];
      expect(linesFor({ kind: FILE_EVENT_KIND.rulesRun, ...ran })).toEqual([
        `debug ${message} ${JSON.stringify(ran)}`,
      ]);
      const failed = FILE_EVENT_LOG[FILE_EVENT_KIND.rulesRunFailed].message;
      expect(linesFor({ kind: FILE_EVENT_KIND.rulesRunFailed })).toEqual([`warn ${failed} {}`]);
    });

    it('namesASkippedRuleByItsIdAtWarn', () => {
      const id = '4e000000-0000-4000-8000-000000000001';
      const reason = RULE_SKIP_REASON.tooLong;
      const { message } = FILE_EVENT_LOG[FILE_EVENT_KIND.ruleSkipped];
      expect(linesFor({ kind: FILE_EVENT_KIND.ruleSkipped, id, reason })).toEqual([
        `warn ${message} ${JSON.stringify({ rule: id, reason })}`,
      ]);
    });
  });

  describe('aRefusedTransfer', () => {
    it('logsOnlyTheReasonAtInfo', () => {
      const { message } = FILE_EVENT_LOG[FILE_EVENT_KIND.transferRefused];
      const reason = TRANSFER_REFUSAL_REASON.monthLocked;
      expect(linesFor({ kind: FILE_EVENT_KIND.transferRefused, reason })).toEqual([
        `info ${message} ${JSON.stringify({ reason })}`,
      ]);
    });
  });

  describe('pendingTransactions', () => {
    it('logOnlyCountsAndCodesAtInfo', () => {
      const counts = { added: 2, replaced: 1, cleared: 4, leftOut: 3 };
      const outcome = PENDING_OUTCOME.kept;
      const reason = PENDING_REFUSAL_REASON.monthLocked;
      expect([
        ...linesFor({ kind: FILE_EVENT_KIND.pendingImported, ...counts }),
        ...linesFor({ kind: FILE_EVENT_KIND.pendingSettled, outcome }),
        ...linesFor({ kind: FILE_EVENT_KIND.pendingRefused, reason }),
      ]).toEqual([
        `info ${FILE_EVENT_LOG.pendingImported.message} ${JSON.stringify(counts)}`,
        `info ${FILE_EVENT_LOG.pendingSettled.message} ${JSON.stringify({ outcome })}`,
        `info ${FILE_EVENT_LOG.pendingRefused.message} ${JSON.stringify({ reason })}`,
      ]);
    });
  });

  describe('aFailedOpen', () => {
    it('logsTheReasonCodeAtWarn', () => {
      const { level, message } = FILE_EVENT_LOG[FILE_EVENT_KIND.openFailed];
      expect(
        linesFor({
          kind: FILE_EVENT_KIND.openFailed,
          reason: OPEN_FAILURE_REASON.checksumMismatch,
        }),
      ).toEqual([`${level} ${message} {"reason":"checksumMismatch"}`]);
    });
  });

  describe('aRefusedDelete', () => {
    it('logsTheRecordKindItsIdAndTheModuleAtInfo', () => {
      const { level, message } = FILE_EVENT_LOG[FILE_EVENT_KIND.referenceRefused];
      expect(
        linesFor({
          kind: FILE_EVENT_KIND.referenceRefused,
          record: LOGGED_RECORD.account,
          id: 'aaaaaaaa-0000-4000-8000-000000000001',
          module: 'garden',
        }),
      ).toEqual([
        `${level} ${message} {"record":"account","id":"aaaaaaaa-0000-4000-8000-000000000001","module":"garden"}`,
      ]);
    });
  });

  describe('aCommandOfAModuleThatIsNotActive', () => {
    it('logsOnlyTheModuleAndTheCommandKindAtInfo', () => {
      const { message } = FILE_EVENT_LOG[FILE_EVENT_KIND.commandRefused];
      const fields = { module: 'household', command: 'addCategory' };
      expect(linesFor({ kind: FILE_EVENT_KIND.commandRefused, ...fields })).toEqual([
        `info ${message} ${JSON.stringify(fields)}`,
      ]);
    });
  });

  describe('aModuleSwitchedOnOrOff', () => {
    it('logsTheModuleAndWhichWayAtInfo', () => {
      const { message } = FILE_EVENT_LOG[FILE_EVENT_KIND.moduleSwitched];
      const fields = { module: 'household', on: false };
      expect(linesFor({ kind: FILE_EVENT_KIND.moduleSwitched, ...fields })).toEqual([
        `info ${message} ${JSON.stringify(fields)}`,
      ]);
    });
  });

  describe('aSave', () => {
    it('logsWhatStartedItAtInfo', () => {
      const { level, message } = FILE_EVENT_LOG[FILE_EVENT_KIND.saved];
      expect(level).toBe('info');
      expect(linesFor({ kind: FILE_EVENT_KIND.saved, trigger: SAVE_TRIGGER.autosave })).toEqual([
        `${level} ${message} {"trigger":"autosave"}`,
      ]);
    });
  });

  describe('aRefusedSave', () => {
    it('logsTheTriggerAndTheReasonCodeAtWarn', () => {
      const { level, message } = FILE_EVENT_LOG[FILE_EVENT_KIND.saveRefused];
      expect(level).toBe('warn');
      expect(
        linesFor({
          kind: FILE_EVENT_KIND.saveRefused,
          trigger: SAVE_TRIGGER.manual,
          reason: SAVE_REFUSAL_REASON.changedOnDisk,
        }),
      ).toEqual([`${level} ${message} {"trigger":"manual","reason":"changedOnDisk"}`]);
    });
  });

  describe('everyKind', () => {
    it('hasAnEntryWithFixedText', () => {
      expect(Object.keys(FILE_EVENT_LOG).sort()).toEqual(Object.values(FILE_EVENT_KIND).sort());
    });
  });
});
