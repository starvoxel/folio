// ------------------------------
// menu-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { fixedClock, localDate } from '@folio/core';
import { describe, expect, it, vi } from 'vitest';

import { SETUP_FLOW_KIND } from '../setup/setup-flow.js';
import { CLOSE_TARGET, createAppStore, openModuleDialog, showOpenFile } from './app-state.js';
import {
  FIRST_MENU_ENTRIES,
  handleMenuCommand,
  isMenuCommandAvailable,
  LAST_MENU_ENTRIES,
} from './menu-commands.js';

const clock = fixedClock(localDate('2026-11-13'));
const FILE_NAME = 'Household.folio';
const MENU_ENTRIES = [...FIRST_MENU_ENTRIES, ...LAST_MENU_ENTRIES];
const noActions = { save: () => undefined };

describe('handleMenuCommand', () => {
  describe('settings', () => {
    it('showsTheSettingsPage', () => {
      const store = createAppStore(clock);
      handleMenuCommand(store, 'settings', noActions);
      expect(store.getState().page).toBe('settings');
    });
  });

  describe('new', () => {
    it('opensTheSetupDialog', () => {
      const store = createAppStore(clock);
      handleMenuCommand(store, 'new', noActions);
      expect(store.getState().setup.kind).not.toBe(SETUP_FLOW_KIND.closed);
    });
  });

  describe('save', () => {
    it('savesTheOpenBudget', () => {
      let saves = 0;
      handleMenuCommand(createAppStore(clock), 'save', {
        save: () => {
          saves += 1;
        },
      });
      expect(saves).toBe(1);
    });
  });

  describe('closeFile', () => {
    it('asksTheClosePromptToCloseTheFile', () => {
      const store = createAppStore(clock);
      handleMenuCommand(store, 'closeFile', noActions);
      expect(store.getState().closeRequest).toBe(CLOSE_TARGET.file);
    });
  });

  describe('newWhileAModulesDialogIsOpen', () => {
    it('opensNoSecondDialog', () => {
      const store = createAppStore(clock);
      store.setState((state) => openModuleDialog(showOpenFile(state, FILE_NAME), {}));
      handleMenuCommand(store, 'new', noActions);
      expect(store.getState().setup.kind).toBe(SETUP_FLOW_KIND.closed);
    });
  });

  describe('aCommandWithoutAFeatureYet', () => {
    it('leavesTheStateAlone', () => {
      const store = createAppStore(clock);
      const before = store.getState();
      handleMenuCommand(store, 'undo', noActions);
      expect(store.getState()).toBe(before);
    });
  });
});

describe('isMenuCommandAvailable', () => {
  describe('everyMenuEntry', () => {
    it('matchesWhetherTheCommandChangesTheStateOrSaves', () => {
      const changes = MENU_ENTRIES.map((entry) => {
        const store = createAppStore(clock);
        store.setState((state) => showOpenFile(state, FILE_NAME));
        const before = store.getState();
        const save = vi.fn();
        handleMenuCommand(store, entry.command, { save });
        return save.mock.calls.length > 0 || store.getState() !== before;
      });
      expect(changes).toEqual(MENU_ENTRIES.map((entry) => isMenuCommandAvailable(entry.command)));
    });
  });
});

describe('theMenuEntries', () => {
  describe('defaultState', () => {
    it('followsTheHamburgerMenuOfTheRequirements', () => {
      expect(MENU_ENTRIES.map((entry) => entry.label)).toEqual([
        'New',
        'Open',
        'Save',
        'Close file',
        'Undo',
        'Redo',
        'Settings',
        'About',
      ]);
    });
  });
});
