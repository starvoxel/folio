// ------------------------------
// save-coordinator.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Runs the open budget's saves: one at a time, with requests during a save joined into one
 * follow-up, and autosave and import saves timed by `nextSave` (H1.6 to H1.6.5).
 */

import { ok, type Result } from '@folio/core';
import { SAVE_TRIGGER, type SaveTrigger } from '@folio/host-api';

import type { BudgetDocument } from './budget-document.js';
import { SAVE_FAILURE_KIND, type SaveFailure } from './file-session.js';
import { nextSave, SAVE_DECISION_KIND, SAVES_AT_ONCE, type SaveDecision } from './save-timing.js';

/** Starts a callback after a delay; the function it returns cancels it. */
export type StartTimer = (callback: () => void, delayMs: number) => () => void;

/** The save timing settings, in milliseconds. */
export interface SaveTimingSettings {
  readonly autosaveMs: number;
  readonly minGapMs: number;
}

/** What a coordinator needs from the outside. */
export interface SaveCoordinatorDeps {
  readonly document: BudgetDocument;
  /** The current instant in epoch milliseconds. */
  readonly nowMs: () => number;
  readonly startTimer: StartTimer;
  /** Read at every decision, so a changed setting applies to the next one. */
  readonly timing: () => SaveTimingSettings;
}

/** The saves of one open budget. */
export interface SaveCoordinator {
  /**
   * Ask for a save. Manual, close, month and setup saves run at once (or right after the save
   * that is running); autosave and import saves are timed, so they resolve to null.
   */
  request(trigger: SaveTrigger): Promise<Result<null, SaveFailure> | null>;
  /** Resolves once no save runs and none is waiting to follow. */
  settled(): Promise<void>;
  /** Hold timed saves (true), as while the close prompt asks, or let them run again (false). */
  holdTimed(hold: boolean): void;
  /** Stop the timer and every later save, for closing the file. */
  dispose(): void;
}

/**
 * Failures that the next timed save would only repeat: the file on disk is not the one that was
 * read, or it is gone. Timed saves stop until a save the person asks for succeeds (AD-12).
 */
const STOPS_TIMED_SAVES: ReadonlySet<SaveFailure['kind']> = new Set([
  SAVE_FAILURE_KIND.changedOnDisk,
  SAVE_FAILURE_KIND.fileGone,
]);

/**
 * Make the coordinator of a document's saves. It watches the document for its first unsaved
 * change and keeps one timer for the next timed save.
 * @param deps - The document, the clock, the timer and the settings.
 * @returns The coordinator.
 */
export function createSaveCoordinator(deps: SaveCoordinatorDeps): SaveCoordinator {
  const { document, nowMs } = deps;
  let dirtySinceMs: number | null = document.store.getState().dirty ? nowMs() : null;
  let lastSaveMs: number | null = null;
  let importWaiting = false;
  let timedStopped = false;
  let timedHeld = false;
  let lastFailed = false;
  let disposed = false;
  let cancelTimer: (() => void) | null = null;
  let running: Promise<Result<null, SaveFailure>> | null = null;
  let followUp: Promise<Result<null, SaveFailure>> | null = null;
  let followUpTrigger: SaveTrigger | null = null;

  const clearTimer = (): void => {
    cancelTimer?.();
    cancelTimer = null;
  };

  const decide = (): SaveDecision =>
    nextSave({
      nowMs: nowMs(),
      dirtySinceMs,
      lastSaveMs,
      importWaiting,
      lastFailed,
      autosaveMs: deps.timing().autosaveMs,
      minGapMs: deps.timing().minGapMs,
    });

  // `reschedule` and `save` call each other: a save ends by planning the next timed one.
  const reschedule = (): void => {
    clearTimer();
    if (disposed || timedStopped || timedHeld || running !== null) {
      return;
    }
    const decision = decide();
    const trigger = importWaiting ? SAVE_TRIGGER.import : SAVE_TRIGGER.autosave;
    if (decision.kind === SAVE_DECISION_KIND.saveNow) {
      void save(trigger);
    } else if (decision.kind === SAVE_DECISION_KIND.scheduleAt) {
      cancelTimer = deps.startTimer(() => {
        cancelTimer = null;
        reschedule();
      }, decision.atMs - nowMs());
    }
  };

  const finish = (result: Result<null, SaveFailure>, startedMs: number): void => {
    running = null;
    lastFailed = !result.ok;
    if (result.ok) {
      importWaiting = false;
      timedStopped = false;
    } else if (STOPS_TIMED_SAVES.has(result.error.kind)) {
      timedStopped = true;
    }
    if (!document.store.getState().dirty) {
      dirtySinceMs = null;
    } else if (result.ok) {
      // Edits made while the save ran are newer than it: the next autosave counts from its start.
      dirtySinceMs = startedMs;
    }
  };

  const write = async (
    trigger: SaveTrigger,
    startedMs: number,
  ): Promise<Result<null, SaveFailure>> => {
    const result = await document.save(trigger);
    finish(result, startedMs);
    return result;
  };

  const start = (trigger: SaveTrigger): Promise<Result<null, SaveFailure>> => {
    if (disposed || !document.store.getState().dirty) {
      return Promise.resolve(ok(null));
    }
    clearTimer();
    const startedMs = nowMs();
    lastSaveMs = startedMs;
    running = write(trigger, startedMs);
    return running;
  };

  // Plan the next timed save once this one ends, unless a follow-up is about to run.
  const rescheduleAfter = async (started: Promise<unknown>): Promise<void> => {
    await started;
    if (followUp === null) {
      reschedule();
    }
  };

  const runFollowUp = async (
    before: Promise<unknown>,
    trigger: SaveTrigger,
  ): Promise<Result<null, SaveFailure>> => {
    await before;
    const next = followUpTrigger ?? trigger;
    followUp = null;
    followUpTrigger = null;
    return save(next);
  };

  const save = (trigger: SaveTrigger): Promise<Result<null, SaveFailure>> => {
    if (running === null) {
      const started = start(trigger);
      void rescheduleAfter(started);
      return started;
    }
    // A trigger that saves at once wins over a timed one, so the log names why it really ran.
    if (followUpTrigger === null || SAVES_AT_ONCE.has(trigger)) {
      followUpTrigger = trigger;
    }
    followUp ??= runFollowUp(running, trigger);
    return followUp;
  };

  const stopWatching = document.store.subscribe(() => {
    const { dirty } = document.store.getState();
    if (dirty && dirtySinceMs === null) {
      dirtySinceMs = nowMs();
      reschedule();
    } else if (!dirty && dirtySinceMs !== null && running === null) {
      dirtySinceMs = null;
      reschedule();
    }
  });

  return {
    request: async (trigger) => {
      if (SAVES_AT_ONCE.has(trigger)) {
        return save(trigger);
      }
      if (trigger === SAVE_TRIGGER.import) {
        importWaiting = true;
      }
      reschedule();
      return null;
    },
    settled: async () => {
      while (running !== null || followUp !== null) {
        await (followUp ?? running);
      }
    },
    holdTimed: (hold) => {
      timedHeld = hold;
      reschedule();
    },
    dispose: () => {
      disposed = true;
      clearTimer();
      stopWatching();
    },
  };
}
