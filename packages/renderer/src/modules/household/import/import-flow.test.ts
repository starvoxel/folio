// ------------------------------
// import-flow.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  BUNDLED_PROFILES,
  FAILURE,
  IMPORT_FAILURE_CODE,
  importAccounts,
  NULL_SEAMS,
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  stageForAccount,
  err,
  ok,
  localDate,
} from '@folio/core';
import { describe, expect, it } from 'vitest';

import { CHOSEN_FILE, importBudget } from '#tests/support/import-budget.js';
import {
  addedCount,
  chooseAccount,
  chooseRow,
  draftOf,
  FILE_PROBLEM_KIND,
  IMPORT_FLOW_KIND,
  IMPORT_START,
  settleImport,
  pendingLogOf,
  settleReading,
  type FileProblem,
  type ImportFlow,
  type StageFile,
} from './import-flow.js';

const model = importBudget();
const [matching, other] = importAccounts(model, BUNDLED_PROFILES);
const stage: StageFile = (file, into) =>
  stageForAccount(model, file.contents, into, {
    importedOn: localDate('2026-12-31'),
    lockedMonths: [],
    thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
    seams: NULL_SEAMS,
  });
const problem: FileProblem = {
  kind: FILE_PROBLEM_KIND.invalid,
  failure: { code: IMPORT_FAILURE_CODE.noRows },
};

if (matching === undefined || other === undefined) {
  throw new Error('The test budget has two accounts');
}
const READING = {
  kind: IMPORT_FLOW_KIND.reading,
  file: { path: '/data/eq-bank.csv', name: 'eq-bank.csv' },
} as const;
const previewed = settleReading(READING, ok(CHOSEN_FILE), matching, stage);

/**
 * @param flow - A step that must have a draft.
 * @returns The lines of the rows it would add.
 */
function includedLines(flow: ImportFlow): readonly number[] {
  const rows = draftOf(flow)?.rows ?? [];
  return rows.filter((row) => row.isIncluded).map((row) => row.line);
}

describe('settleReading', () => {
  describe('aFileThatCouldNotBeRead', () => {
    it('goesBackToTheFirstStepWithTheProblem', () => {
      expect(settleReading(READING, err(problem), null, stage)).toEqual({
        kind: IMPORT_FLOW_KIND.choosing,
        unread: { name: READING.file.name, problem },
      });
    });
  });

  describe('aFileWithASuggestedAccount', () => {
    it('stagesItForThatAccount', () => {
      expect(draftOf(previewed)?.accountId).toBe(matching.account.id);
    });
  });

  describe('aFileWithNoSuggestion', () => {
    it('waitsForAnAccount', () => {
      const flow = settleReading(READING, ok(CHOSEN_FILE), null, stage);
      expect(flow).toMatchObject({ kind: IMPORT_FLOW_KIND.preview, accountId: null, staged: null });
      expect(draftOf(flow)).toBeNull();
    });
  });

  describe('aFileThatIsNoLongerBeingRead', () => {
    it('changesNothing', () => {
      expect(settleReading(IMPORT_START, ok(CHOSEN_FILE), null, stage)).toBe(IMPORT_START);
    });
  });
});

describe('chooseAccount', () => {
  describe('anAccountWithAnotherProvider', () => {
    it('hasNoDraftAndCannotBeImported', () => {
      const flow = chooseAccount(previewed, other, stage);
      expect(flow).toMatchObject({ accountId: other.account.id, staged: { ok: false } });
      expect(settleImport(flow, null)).toBe(flow);
    });
  });

  describe('outsideThePreview', () => {
    it('changesNothing', () => {
      expect(chooseAccount(IMPORT_START, matching, stage)).toBe(IMPORT_START);
    });
  });
});

describe('chooseRow', () => {
  describe('aRowOfThePreview', () => {
    it('isLeftOutAndTakenBack', () => {
      const [line = 0] = includedLines(previewed);
      const skipped = chooseRow(previewed, line, false, NULL_SEAMS.transfers);
      expect(includedLines(skipped)).not.toContain(line);
      expect(chooseRow(skipped, line, true, NULL_SEAMS.transfers)).toEqual(previewed);
    });
  });

  describe('outsideThePreview', () => {
    it('changesNothing', () => {
      expect(chooseRow(IMPORT_START, 1, true, NULL_SEAMS.transfers)).toBe(IMPORT_START);
    });
  });
});

describe('settleImport', () => {
  describe('anImportThatWasMade', () => {
    it('endsWithHowManyWereAdded', () => {
      const draft = draftOf(previewed);
      expect(settleImport(previewed, null)).toEqual({
        kind: IMPORT_FLOW_KIND.done,
        accountId: matching.account.id,
        added: draft === null ? 0 : addedCount(draft),
        replaced: 0,
        cleared: 0,
      });
    });
  });

  describe('anImportThatWasRefused', () => {
    it('keepsThePreviewWithTheReason', () => {
      const refused = { code: FAILURE.accountArchived };
      const flow = settleImport(previewed, refused);
      expect(flow).toMatchObject({ kind: IMPORT_FLOW_KIND.preview, refused });
      expect(draftOf(flow)).toBe(draftOf(previewed));
    });
  });
});

describe('pendingLogOf', () => {
  describe('anImportWithoutPendingRows', () => {
    it('isNull', () => {
      const draft = draftOf(previewed);
      expect(draft && pendingLogOf(draft)).toBeNull();
    });
  });

  describe('aSkippedPendingRow', () => {
    it('isLeftOutUnlessItIsADuplicate', () => {
      const draft = draftOf(previewed);
      const rows = (draft?.rows ?? []).slice(0, 3).map((row, index) => ({
        ...row,
        isPending: true,
        isIncluded: index === 0,
        isDuplicate: index === 1,
      }));
      expect(draft && pendingLogOf({ ...draft, rows, pendingUnread: 4 })).toEqual({
        added: 1,
        replaced: 0,
        cleared: 0,
        leftOut: 5,
      });
    });
  });
});
