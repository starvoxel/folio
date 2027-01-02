// ------------------------------
// menu-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { fixedClock, localDate } from '@folio/core';
import { describe, expect, it, vi } from 'vitest';

import { openSetup, SETUP_FLOW_KIND } from '../setup/setup-flow.js';
import {
  CLOSE_TARGET,
  closeImport,
  createAppStore,
  showOpenFile,
  updateSetup,
} from './app-state.js';
import { handleMenuCommand, isMenuCommandAvailable, MENU_ENTRIES } from './menu-commands.js';

const clock = fixedClock(localDate('2026-11-13'));
const FILE_NAME = 'Household.folio';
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

  describe('importCsv', () => {
    it('opensTheImportDialogOverAnOpenFile', () => {
      const store = createAppStore(clock);
      store.setState((state) => showOpenFile(state, FILE_NAME));
      handleMenuCommand(store, 'importCsv', noActions);
      expect(store.getState().importRequest).toEqual({ files: [], accountId: null });
    });

    it('doesNothingWithNoFileOpen', () => {
      const store = createAppStore(clock);
      handleMenuCommand(store, 'importCsv', noActions);
      expect(store.getState().importRequest).toBeNull();
    });
  });

  describe('aCommandWhileADialogIsOpen', () => {
    it('opensNoSecondDialog', () => {
      const store = createAppStore(clock);
      store.setState((state) => showOpenFile(state, FILE_NAME));
      handleMenuCommand(store, 'importCsv', noActions);
      handleMenuCommand(store, 'new', noActions);
      expect(store.getState().setup.kind).toBe(SETUP_FLOW_KIND.closed);
      store.setState((state) => updateSetup(closeImport(state), openSetup));
      handleMenuCommand(store, 'importCsv', noActions);
      expect(store.getState().importRequest).toBeNull();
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
  describe('importWithNothingToImportInto', () => {
    it('isOff', () => {
      expect(isMenuCommandAvailable('importCsv', false)).toBe(false);
    });
  });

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
      expect(changes).toEqual(
        MENU_ENTRIES.map((entry) => isMenuCommandAvailable(entry.command, true)),
      );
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
