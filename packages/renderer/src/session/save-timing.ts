// ------------------------------
// save-timing.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Decides when the open budget saves next: now, at a time, or not at all, from the save timing
 * settings and a clock reading (H1.6 to H1.6.4). Pure, so a fixed clock tests every rule.
 */

import { SAVE_TRIGGER, type SaveTrigger } from '@folio/host-api';

/**
 * The triggers that save at once, whatever the gap: the person asked (H1.6.1), the app or file is
 * closing (H1.6.3), a month was closed or reopened (H1.6.2), or setup made the file.
 */
export const SAVES_AT_ONCE: ReadonlySet<SaveTrigger> = new Set([
  SAVE_TRIGGER.manual,
  SAVE_TRIGGER.close,
  SAVE_TRIGGER.monthChange,
  SAVE_TRIGGER.setup,
]);

/** What the timing says to do. */
export const SAVE_DECISION_KIND = {
  saveNow: 'saveNow',
  scheduleAt: 'scheduleAt',
  none: 'none',
} as const;

/** What the timing says to do. */
export type SaveDecision =
  | { readonly kind: typeof SAVE_DECISION_KIND.saveNow }
  | { readonly kind: typeof SAVE_DECISION_KIND.scheduleAt; readonly atMs: number }
  | { readonly kind: typeof SAVE_DECISION_KIND.none };

/** Everything the next save depends on, in epoch milliseconds. */
export interface SaveTiming {
  readonly nowMs: number;
  /** When the first change the file does not have was made; null when there is none. */
  readonly dirtySinceMs: number | null;
  /** When the last save started, successful or not; null before the first. */
  readonly lastSaveMs: number | null;
  /** True while a confirmed import waits for its save (H1.6.4). */
  readonly importWaiting: boolean;
  /** True when the last save failed, so the next timed one waits a whole interval, gap or not. */
  readonly lastFailed: boolean;
  readonly autosaveMs: number;
  readonly minGapMs: number;
}

const MS_PER_MINUTE = 60_000;

/**
 * Turn minutes from the settings into milliseconds.
 * @param minutes - Whole minutes.
 * @returns The same span in milliseconds.
 */
export function minutesToMs(minutes: number): number {
  return minutes * MS_PER_MINUTE;
}

const NONE: SaveDecision = { kind: SAVE_DECISION_KIND.none };
const SAVE_NOW: SaveDecision = { kind: SAVE_DECISION_KIND.saveNow };

/**
 * Decide when the next save that may wait happens: the autosave, due the interval after the first
 * unsaved change, or the save a confirmed import asked for, due at once. Either is held back until
 * the minimum gap since the last save has passed, so many imports in a row become one save, and
 * after a failed save until a whole interval has passed.
 * @param timing - The clock reading, the state of the file and the settings.
 * @returns Save now, save at a time, or nothing when the file has no unsaved changes.
 */
export function nextSave(timing: SaveTiming): SaveDecision {
  if (timing.dirtySinceMs === null) {
    return NONE;
  }
  const autosaveDue = timing.dirtySinceMs + timing.autosaveMs;
  const due = timing.importWaiting ? Math.min(timing.nowMs, autosaveDue) : autosaveDue;
  // A failed save is retried no sooner than an interval later, so a full disk is not hammered.
  const wait = timing.lastFailed ? Math.max(timing.minGapMs, timing.autosaveMs) : timing.minGapMs;
  const gapEnds = timing.lastSaveMs === null ? due : timing.lastSaveMs + wait;
  const atMs = Math.max(due, gapEnds);
  return atMs <= timing.nowMs ? SAVE_NOW : { kind: SAVE_DECISION_KIND.scheduleAt, atMs };
}
