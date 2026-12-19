// ------------------------------
// save-timing.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { SAVE_TRIGGER } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import {
  minutesToMs,
  nextSave,
  SAVE_DECISION_KIND,
  SAVES_AT_ONCE,
  type SaveTiming,
} from './save-timing.js';

const FIVE_MINUTES = minutesToMs(5);
const base: SaveTiming = {
  nowMs: 0,
  dirtySinceMs: null,
  lastSaveMs: null,
  importWaiting: false,
  lastFailed: false,
  autosaveMs: FIVE_MINUTES,
  minGapMs: FIVE_MINUTES,
};

describe('nextSave', () => {
  describe('noUnsavedChanges', () => {
    it('plansNothing', () => {
      expect(nextSave({ ...base, importWaiting: true })).toEqual({
        kind: SAVE_DECISION_KIND.none,
      });
    });
  });

  describe('aFirstChange', () => {
    it('schedulesTheAutosaveOneIntervalLater', () => {
      expect(nextSave({ ...base, nowMs: 1000, dirtySinceMs: 1000 })).toEqual({
        kind: SAVE_DECISION_KIND.scheduleAt,
        atMs: 1000 + FIVE_MINUTES,
      });
    });
  });

  describe('theIntervalReached', () => {
    it('savesNowExactlyThen', () => {
      expect(nextSave({ ...base, nowMs: FIVE_MINUTES, dirtySinceMs: 0 }).kind).toBe(
        SAVE_DECISION_KIND.saveNow,
      );
      expect(nextSave({ ...base, nowMs: FIVE_MINUTES - 1, dirtySinceMs: 0 }).kind).toBe(
        SAVE_DECISION_KIND.scheduleAt,
      );
    });
  });

  describe('anAutosaveDueInsideTheGap', () => {
    it('waitsForTheGapToEnd', () => {
      const timing = { ...base, autosaveMs: minutesToMs(1), lastSaveMs: 0, dirtySinceMs: 0 };
      expect(nextSave({ ...timing, nowMs: minutesToMs(1) })).toEqual({
        kind: SAVE_DECISION_KIND.scheduleAt,
        atMs: FIVE_MINUTES,
      });
    });
  });

  describe('anImportOutsideTheGap', () => {
    it('savesNow', () => {
      const timing = {
        ...base,
        nowMs: minutesToMs(9),
        lastSaveMs: 0,
        dirtySinceMs: minutesToMs(9),
      };
      expect(nextSave({ ...timing, importWaiting: true }).kind).toBe(SAVE_DECISION_KIND.saveNow);
    });
  });

  describe('anImportInsideTheGap', () => {
    it('schedulesOneSaveForWhenTheGapEnds', () => {
      const timing = {
        ...base,
        nowMs: minutesToMs(2),
        lastSaveMs: 0,
        dirtySinceMs: minutesToMs(1),
      };
      expect(nextSave({ ...timing, importWaiting: true })).toEqual({
        kind: SAVE_DECISION_KIND.scheduleAt,
        atMs: FIVE_MINUTES,
      });
    });
  });

  describe('aFailedSaveWithNoGap', () => {
    it('isRetriedOneIntervalLater', () => {
      const timing = { ...base, minGapMs: 0, nowMs: 10, lastSaveMs: 10, dirtySinceMs: 0 };
      expect(nextSave({ ...timing, lastFailed: true, importWaiting: true })).toEqual({
        kind: SAVE_DECISION_KIND.scheduleAt,
        atMs: 10 + FIVE_MINUTES,
      });
    });
  });

  describe('noGap', () => {
    it('letsAnImportSaveAtOnce', () => {
      const timing = { ...base, minGapMs: 0, nowMs: 10, lastSaveMs: 9, dirtySinceMs: 10 };
      expect(nextSave({ ...timing, importWaiting: true }).kind).toBe(SAVE_DECISION_KIND.saveNow);
    });
  });
});

describe('SAVES_AT_ONCE', () => {
  describe('everyReason', () => {
    it('holdsOnlyTheOnesThatAreNeverDelayed', () => {
      expect([...SAVES_AT_ONCE].sort()).toEqual(
        [
          SAVE_TRIGGER.close,
          SAVE_TRIGGER.manual,
          SAVE_TRIGGER.monthChange,
          SAVE_TRIGGER.setup,
        ].sort(),
      );
    });
  });
});
