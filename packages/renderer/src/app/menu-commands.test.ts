// ------------------------------
// menu-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { fixedClock, localDate } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { SETUP_FLOW_KIND } from '../setup/setup-flow.js';
import { createAppStore } from './app-state.js';
import { handleMenuCommand, MENU_ENTRIES } from './menu-commands.js';

const clock = fixedClock(localDate('2026-11-13'));

describe('handleMenuCommand', () => {
  describe('settings', () => {
    it('showsTheSettingsPage', () => {
      const store = createAppStore(clock);
      handleMenuCommand(store, 'settings');
      expect(store.getState().page).toBe('settings');
    });
  });

  describe('new', () => {
    it('opensTheSetupDialog', () => {
      const store = createAppStore(clock);
      handleMenuCommand(store, 'new');
      expect(store.getState().setup.kind).not.toBe(SETUP_FLOW_KIND.closed);
    });
  });

  describe('aCommandWithoutAFeatureYet', () => {
    it('leavesTheStateAlone', () => {
      const store = createAppStore(clock);
      const before = store.getState();
      handleMenuCommand(store, 'importCsv');
      expect(store.getState()).toBe(before);
    });
  });
});

describe('MENU_ENTRIES', () => {
  describe('defaultState', () => {
    it('followsTheHamburgerMenuOfTheRequirements', () => {
      expect(MENU_ENTRIES.map((entry) => entry.label)).toEqual([
        'New',
        'Open',
        'Save',
        'Close file',
        'Undo',
        'Redo',
        'Import CSV',
        'Settings',
        'About',
      ]);
    });
  });
});
