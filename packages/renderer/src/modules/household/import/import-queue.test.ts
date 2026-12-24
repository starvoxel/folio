// ------------------------------
// import-queue.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import type { FileRef } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import { IMPORT_FLOW_KIND, IMPORT_START } from './import-flow.js';
import { addFiles, moveFile, nextFile, startQueue, type ImportQueue } from './import-queue.js';

const [first, second, third] = ['a.csv', 'b.csv', 'c.csv'].map((name): FileRef => ({
  path: `/data/${name}`,
  name,
}));
if (first === undefined || second === undefined || third === undefined) {
  throw new Error('The test has three files');
}

/**
 * @param file - The file.
 * @returns The step in which it is being read.
 */
function reading(file: FileRef): ImportQueue['flow'] {
  return { kind: IMPORT_FLOW_KIND.reading, file };
}

const twoFiles = startQueue([first, second]);
const backAtTheFirstStep = moveFile(twoFiles, () => IMPORT_START);

describe('startQueue', () => {
  describe('withFiles', () => {
    it('readsTheFirstAndKeepsTheRestWaiting', () => {
      expect(twoFiles).toEqual({ flow: reading(first), waiting: [second] });
    });
  });

  describe('withNoFiles', () => {
    it('waitsForThePersonToChoose', () => {
      expect(startQueue([])).toEqual({ flow: IMPORT_START, waiting: [] });
    });
  });
});

describe('addFiles', () => {
  describe('whileAFileIsBeingChecked', () => {
    it('putsThemAtTheEndAndKeepsTheSameStep', () => {
      const added = addFiles(twoFiles, [third]);
      expect(added.waiting).toEqual([second, third]);
      expect(added.flow).toBe(twoFiles.flow);
    });
  });

  describe('onTheFirstStep', () => {
    it('readsThemBeforeTheFilesAlreadyWaiting', () => {
      expect(addFiles(backAtTheFirstStep, [third])).toEqual({
        flow: reading(third),
        waiting: [second],
      });
    });
  });

  describe('noFiles', () => {
    it('changesNothing', () => {
      expect(addFiles(backAtTheFirstStep, [])).toBe(backAtTheFirstStep);
    });
  });
});

describe('nextFile', () => {
  describe('withAFileWaiting', () => {
    it('readsIt', () => {
      expect(nextFile(backAtTheFirstStep)).toEqual({ flow: reading(second), waiting: [] });
    });
  });

  describe('withNothingWaiting', () => {
    it('changesNothing', () => {
      const last = startQueue([first]);
      expect(nextFile(last)).toBe(last);
    });
  });
});
