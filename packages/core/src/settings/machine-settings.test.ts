// ------------------------------
// machine-settings.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { DEFAULT_MACHINE_SETTINGS, readMachineSettings } from './machine-settings.js';

describe('readMachineSettings', () => {
  describe('nothingStored', () => {
    it('returnsTheDefaults', () => {
      expect(readMachineSettings(null)).toEqual(DEFAULT_MACHINE_SETTINGS);
      expect(readMachineSettings(undefined)).toEqual(DEFAULT_MACHINE_SETTINGS);
    });
  });

  describe('validSettings', () => {
    it('returnsThem', () => {
      expect(
        readMachineSettings({ theme: 'dark', autosaveMinutes: 10, saveGapMinutes: 0 }),
      ).toEqual({ theme: 'dark', autosaveMinutes: 10, saveGapMinutes: 0 });
    });
  });

  describe('missingTheme', () => {
    it('fillsInTheDefault', () => {
      expect(readMachineSettings({})).toEqual(DEFAULT_MACHINE_SETTINGS);
    });
  });

  describe('anUnknownTheme', () => {
    it('returnsTheDefaults', () => {
      expect(readMachineSettings({ theme: 'neon' })).toEqual(DEFAULT_MACHINE_SETTINGS);
    });
  });

  describe('aSaveTimingOutOfRange', () => {
    it('defaultsThatFieldAlone', () => {
      expect(
        readMachineSettings({ theme: 'dark', autosaveMinutes: 0, saveGapMinutes: 2.5 }),
      ).toEqual({ ...DEFAULT_MACHINE_SETTINGS, theme: 'dark' });
    });
  });

  describe('notAnObject', () => {
    it('returnsTheDefaults', () => {
      expect(readMachineSettings('dark')).toEqual(DEFAULT_MACHINE_SETTINGS);
      expect(readMachineSettings(42)).toEqual(DEFAULT_MACHINE_SETTINGS);
    });
  });
});
