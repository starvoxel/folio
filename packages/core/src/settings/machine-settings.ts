// ------------------------------
// machine-settings.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Settings that belong to this computer, not the budget file (the theme and the save timing), with
 * their defaults and a tolerant reader.
 */

import { z } from 'zod';

import { parseWithSchema } from '../support/schema.js';

/** How the app chooses its colours (H1.9): a fixed theme, or follow the system. */
export type ThemePreference = 'light' | 'dark' | 'system';

/** Settings kept on the machine, not in the budget file (AD-11). */
export interface MachineSettings {
  readonly theme: ThemePreference;
  /** Minutes from the first unsaved change to the autosave (H1.6). */
  readonly autosaveMinutes: number;
  /** The fewest minutes between two saves that may wait: autosave and after an import (H1.6.4). */
  readonly saveGapMinutes: number;
}

/** The settings of a machine that has stored none. */
export const DEFAULT_MACHINE_SETTINGS: MachineSettings = {
  theme: 'system',
  autosaveMinutes: 5,
  saveGapMinutes: 5,
};

/** The range Settings accepts for each save timing, in whole minutes. */
export const SAVE_MINUTES_RANGE = {
  autosave: { min: 1, max: 60 },
  gap: { min: 0, max: 60 },
} as const;

/** The list of theme choices, in the order Settings shows them. */
export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];

// Each field falls back on its own, so one bad value does not reset the others.
const machineSettingsSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).catch(DEFAULT_MACHINE_SETTINGS.theme),
  autosaveMinutes: z
    .number()
    .int()
    .min(SAVE_MINUTES_RANGE.autosave.min)
    .max(SAVE_MINUTES_RANGE.autosave.max)
    .catch(DEFAULT_MACHINE_SETTINGS.autosaveMinutes),
  saveGapMinutes: z
    .number()
    .int()
    .min(SAVE_MINUTES_RANGE.gap.min)
    .max(SAVE_MINUTES_RANGE.gap.max)
    .catch(DEFAULT_MACHINE_SETTINGS.saveGapMinutes),
});

/**
 * Turn stored settings, which are untrusted JSON, into valid settings. Anything unreadable falls
 * back to the defaults: a damaged settings file must never stop the app from starting.
 * @param raw - The stored value, or null when nothing is stored.
 * @returns Valid machine settings.
 */
export function readMachineSettings(raw: unknown): MachineSettings {
  if (raw === null || raw === undefined) {
    return DEFAULT_MACHINE_SETTINGS;
  }
  const parsed = parseWithSchema(machineSettingsSchema, raw);
  return parsed.ok ? parsed.value : DEFAULT_MACHINE_SETTINGS;
}
