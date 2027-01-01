// ------------------------------
// save-coordinator.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createBudget, createStore, err, fixedClock, localDate, ok } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { SAVE_TRIGGER, type SaveTrigger } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import type { BudgetDocument, BudgetDocumentState } from './budget-document.js';
import { SAVE_FAILURE_KIND, type SaveFailure } from './file-session.js';
import { createSaveCoordinator, type SaveCoordinator } from './save-coordinator.js';
import { minutesToMs } from './save-timing.js';

const FIVE_MINUTES = minutesToMs(5);
const model = createBudget('Household', fixedClock(localDate('2026-12-19')), SHIPPED_REGISTRY);

/** Stands in for what the coordinator never calls. */
function notUsed(): never {
  throw new Error('Not used');
}

interface PendingSave {
  readonly trigger: SaveTrigger;
  /** Finish the save with success or a failure. */
  readonly finish: (failure?: SaveFailure) => Promise<void>;
}

/**
 * A document whose saves wait until the test finishes them, a clock the test moves, and a timer
 * that fires when the clock passes it.
 * @param timing - The autosave interval and minimum gap; five minutes each unless given.
 * @param timing.autosaveMs - The autosave interval.
 * @param timing.minGapMs - The minimum gap.
 * @returns The coordinator and the controls.
 */
function setup(timing = { autosaveMs: FIVE_MINUTES, minGapMs: FIVE_MINUTES }) {
  let now = 0;
  let timers: { atMs: number; callback: () => void }[] = [];
  const pending: PendingSave[] = [];
  const store = createStore<BudgetDocumentState>({
    model,
    dirty: false,
    saving: false,
    saveFailure: null,
  });
  const document: BudgetDocument = {
    store,
    lockedMonths: () => [],
    activeModules: () => [],
    report: notUsed,
    dispatch: notUsed,
    save: (trigger) => {
      const saving = store.getState().model;
      store.setState((state) => ({ ...state, saving: true }));
      return new Promise((resolve) => {
        pending.push({
          trigger,
          finish: async (failure) => {
            store.setState((state) => ({
              ...state,
              saving: false,
              dirty: state.dirty && (failure !== undefined || state.model !== saving),
              saveFailure: failure ?? null,
            }));
            resolve(failure === undefined ? ok(null) : err(failure));
            await flush();
          },
        });
      });
    },
  };
  const coordinator: SaveCoordinator = createSaveCoordinator({
    document,
    nowMs: () => now,
    startTimer: (callback, delayMs) => {
      const timer = { atMs: now + delayMs, callback };
      timers.push(timer);
      return () => {
        timers = timers.filter((other) => other !== timer);
      };
    },
    timing: () => timing,
  });
  return {
    coordinator,
    pending,
    /** Make an edit: a new model, so the document is dirty. */
    edit: () => {
      store.setState((state) => ({ ...state, model: { ...state.model }, dirty: true }));
    },
    /** Move the clock and fire every timer it passes. */
    advanceTo: async (atMs: number) => {
      now = atMs;
      for (const timer of timers.filter((one) => one.atMs <= atMs)) {
        timers = timers.filter((other) => other !== timer);
        timer.callback();
      }
      await flush();
    },
    timerTimes: () => timers.map((timer) => timer.atMs),
    state: () => store.getState(),
  };
}

/** Let every queued promise callback run. */
async function flush(): Promise<void> {
  for (let round = 0; round < 10; round += 1) {
    await Promise.resolve();
  }
}

describe('createSaveCoordinator', () => {
  describe('aCleanFile', () => {
    it('setsNoTimerAndAManualSaveWritesNothing', async () => {
      const { coordinator, pending, timerTimes } = setup();
      expect(timerTimes()).toEqual([]);
      expect(await coordinator.request(SAVE_TRIGGER.manual)).toEqual(ok(null));
      expect(pending).toEqual([]);
    });
  });

  describe('aFirstEdit', () => {
    it('autosavesExactlyOneIntervalLater', async () => {
      const { pending, edit, advanceTo, timerTimes } = setup();
      await advanceTo(1000);
      edit();
      expect(timerTimes()).toEqual([1000 + FIVE_MINUTES]);
      await advanceTo(1000 + FIVE_MINUTES - 1);
      expect(pending).toEqual([]);
      await advanceTo(1000 + FIVE_MINUTES);
      expect(pending.map((save) => save.trigger)).toEqual([SAVE_TRIGGER.autosave]);
    });
  });

  describe('editsAfterAnAutosave', () => {
    it('neverAutosaveTwiceWithinTheGap', async () => {
      const { pending, edit, advanceTo, timerTimes } = setup({
        autosaveMs: minutesToMs(1),
        minGapMs: FIVE_MINUTES,
      });
      edit();
      await advanceTo(minutesToMs(1));
      await pending[0]?.finish();
      edit();
      expect(timerTimes()).toEqual([minutesToMs(1) + FIVE_MINUTES]);
      await advanceTo(minutesToMs(2));
      expect(pending).toHaveLength(1);
    });
  });

  describe('threeImportsInsideTheGap', () => {
    it('becomeOneSaveWhenTheGapEnds', async () => {
      const { coordinator, pending, edit, advanceTo, timerTimes } = setup();
      edit();
      void coordinator.request(SAVE_TRIGGER.manual);
      await pending[0]?.finish();
      for (const minute of [1, 2, 3]) {
        await advanceTo(minutesToMs(minute));
        edit();
        expect(await coordinator.request(SAVE_TRIGGER.import)).toBeNull();
      }
      expect(timerTimes()).toEqual([FIVE_MINUTES]);
      await advanceTo(FIVE_MINUTES);
      expect(pending.map((save) => save.trigger)).toEqual([
        SAVE_TRIGGER.manual,
        SAVE_TRIGGER.import,
      ]);
    });
  });

  describe('aManualSaveBeforeAScheduledOne', () => {
    it('cancelsItAndItIsNotRepeated', async () => {
      const { coordinator, pending, edit, advanceTo, timerTimes } = setup();
      edit();
      const saved = coordinator.request(SAVE_TRIGGER.manual);
      expect(timerTimes()).toEqual([]);
      await pending[0]?.finish();
      expect(await saved).toEqual(ok(null));
      await advanceTo(FIVE_MINUTES * 3);
      expect(pending).toHaveLength(1);
    });
  });

  describe('aMonthChangeInsideTheGap', () => {
    it('savesAtOnce', async () => {
      const { coordinator, pending, edit, advanceTo } = setup();
      edit();
      void coordinator.request(SAVE_TRIGGER.manual);
      await pending[0]?.finish();
      await advanceTo(minutesToMs(1));
      edit();
      void coordinator.request(SAVE_TRIGGER.monthChange);
      expect(pending.map((save) => save.trigger)).toEqual([
        SAVE_TRIGGER.manual,
        SAVE_TRIGGER.monthChange,
      ]);
    });
  });

  describe('requestsDuringASave', () => {
    it('produceOneFollowUpThatCarriesTheNewerEdits', async () => {
      const { coordinator, pending, edit, state } = setup();
      edit();
      const first = coordinator.request(SAVE_TRIGGER.manual);
      edit();
      const second = coordinator.request(SAVE_TRIGGER.manual);
      const third = coordinator.request(SAVE_TRIGGER.close);
      expect(pending).toHaveLength(1);
      await pending[0]?.finish();
      expect(state().dirty).toBe(true);
      expect(pending.map((save) => save.trigger)).toEqual([
        SAVE_TRIGGER.manual,
        SAVE_TRIGGER.close,
      ]);
      await pending[1]?.finish();
      expect(await first).toEqual(ok(null));
      expect(await second).toEqual(ok(null));
      expect(await third).toEqual(ok(null));
      expect(state().dirty).toBe(false);
    });
  });

  describe('editsDuringAnAutosave', () => {
    it('stayDirtyAndAutosaveAnIntervalAfterThatSaveStarted', async () => {
      const { pending, edit, advanceTo, timerTimes } = setup();
      edit();
      await advanceTo(FIVE_MINUTES);
      edit();
      await pending[0]?.finish();
      expect(timerTimes()).toEqual([FIVE_MINUTES * 2]);
    });
  });

  describe('aFileChangedOnDisk', () => {
    it('stopsTimedSavesUntilASaveThePersonAskedForSucceeds', async () => {
      const { coordinator, pending, edit, advanceTo, timerTimes, state } = setup();
      edit();
      await advanceTo(FIVE_MINUTES);
      await pending[0]?.finish({ kind: SAVE_FAILURE_KIND.changedOnDisk });
      expect(state().dirty).toBe(true);
      expect(timerTimes()).toEqual([]);
      void coordinator.request(SAVE_TRIGGER.manual);
      await pending[1]?.finish();
      edit();
      expect(timerTimes()).toHaveLength(1);
    });
  });

  describe('aSaveThatFailedForAnotherReason', () => {
    it('isTriedAgainAtTheNextTimedSave', async () => {
      const { pending, edit, advanceTo, timerTimes } = setup();
      edit();
      await advanceTo(FIVE_MINUTES);
      await pending[0]?.finish({ kind: SAVE_FAILURE_KIND.failed });
      expect(timerTimes()).toEqual([FIVE_MINUTES * 2]);
    });
  });

  describe('heldTimedSaves', () => {
    it('waitUntilReleasedWhileASaveThePersonAsksForStillRuns', async () => {
      const { coordinator, pending, edit, advanceTo, timerTimes } = setup();
      edit();
      coordinator.holdTimed(true);
      expect(timerTimes()).toEqual([]);
      await advanceTo(FIVE_MINUTES * 2);
      expect(pending).toEqual([]);
      void coordinator.request(SAVE_TRIGGER.close);
      expect(pending.map((save) => save.trigger)).toEqual([SAVE_TRIGGER.close]);
      await pending[0]?.finish();
      edit();
      expect(timerTimes()).toEqual([]);
      coordinator.holdTimed(false);
      expect(timerTimes()).toHaveLength(1);
    });
  });

  describe('aFailedSaveWithNoGap', () => {
    it('isNotRetriedUntilAnIntervalLater', async () => {
      const { pending, edit, advanceTo, timerTimes } = setup({
        autosaveMs: FIVE_MINUTES,
        minGapMs: 0,
      });
      edit();
      await advanceTo(FIVE_MINUTES);
      await pending[0]?.finish({ kind: SAVE_FAILURE_KIND.failed });
      expect(pending).toHaveLength(1);
      expect(timerTimes()).toEqual([FIVE_MINUTES * 2]);
    });
  });

  describe('settled', () => {
    it('waitsForTheRunningSaveAndItsFollowUp', async () => {
      const { coordinator, pending, edit } = setup();
      edit();
      void coordinator.request(SAVE_TRIGGER.manual);
      edit();
      void coordinator.request(SAVE_TRIGGER.manual);
      let done = false;
      void coordinator.settled().then(() => {
        done = true;
      });
      await pending[0]?.finish();
      expect(done).toBe(false);
      await pending[1]?.finish();
      expect(done).toBe(true);
    });
  });

  describe('dispose', () => {
    it('cancelsTheTimerAndRefusesLaterSaves', async () => {
      const { coordinator, pending, edit, timerTimes } = setup();
      edit();
      coordinator.dispose();
      expect(timerTimes()).toEqual([]);
      expect(await coordinator.request(SAVE_TRIGGER.manual)).toEqual(ok(null));
      expect(pending).toEqual([]);
    });
  });
});
