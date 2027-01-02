// ------------------------------
// app-state.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { DEFAULT_MACHINE_SETTINGS, fixedClock, localDate, yearMonth } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { openSetup, SETUP_CLOSED, SETUP_FLOW_KIND } from '../setup/setup-flow.js';
import {
  applySettings,
  chooseMonth,
  chooseTheme,
  createAppStore,
  initialAppState,
  navigateTo,
  CLOSE_TARGET,
  closeModuleDialog,
  openModuleDialog,
  clearCloseRequest,
  requestClose,
  saveTimingMs,
  showNoFile,
  showOpenFile,
  updateSetup,
} from './app-state.js';

const clock = fixedClock(localDate('2026-11-13'));

describe('openModuleDialog', () => {
  describe('withNoFileOpen', () => {
    it('changesNothing', () => {
      const state = initialAppState(clock);
      expect(openModuleDialog(state, {})).toBe(state);
    });
  });

  describe('overAnOpenFile', () => {
    it('opensOneDialogAtATime', () => {
      const open = showOpenFile(initialAppState(clock), 'Household.folio');
      const dialog = openModuleDialog(open, {});
      expect(dialog.moduleDialog).toEqual({});
      expect(openModuleDialog(dialog, {})).toBe(dialog);
      const setup = updateSetup(open, openSetup);
      expect(openModuleDialog(setup, {})).toBe(setup);
      expect(closeModuleDialog(dialog)).toEqual(open);
    });
  });
});

describe('closeModuleDialog', () => {
  describe('whenItIsClosedAlready', () => {
    it('changesNothing', () => {
      const state = initialAppState(clock);
      expect(closeModuleDialog(state)).toBe(state);
    });
  });
});

describe('initialAppState', () => {
  describe('defaultState', () => {
    it('startsOnOverviewInTheCurrentMonthNotReady', () => {
      expect(initialAppState(clock)).toEqual({
        page: 'overview',
        themePreference: 'system',
        fileName: null,
        saveTiming: { autosaveMinutes: 5, saveGapMinutes: 5 },
        closeRequest: null,
        month: '2026-11',
        ready: false,
        setup: SETUP_CLOSED,
        moduleDialog: null,
      });
    });
  });
});

describe('navigateTo', () => {
  describe('anotherPage', () => {
    it('changesThePage', () => {
      expect(navigateTo(initialAppState(clock), 'accounts').page).toBe('accounts');
    });
  });

  describe('theSamePage', () => {
    it('returnsTheSameState', () => {
      const state = initialAppState(clock);
      expect(navigateTo(state, 'overview')).toBe(state);
    });
  });
});

describe('chooseTheme', () => {
  describe('aNewTheme', () => {
    it('changesTheChoice', () => {
      expect(chooseTheme(initialAppState(clock), 'dark').themePreference).toBe('dark');
    });
  });

  describe('theSameTheme', () => {
    it('returnsTheSameState', () => {
      const state = initialAppState(clock);
      expect(chooseTheme(state, 'system')).toBe(state);
    });
  });
});

describe('chooseMonth', () => {
  describe('anotherMonth', () => {
    it('changesTheMonth', () => {
      expect(chooseMonth(initialAppState(clock), yearMonth('2026-09')).month).toBe('2026-09');
    });
  });

  describe('theSameMonth', () => {
    it('returnsTheSameState', () => {
      const state = initialAppState(clock);
      expect(chooseMonth(state, yearMonth('2026-11'))).toBe(state);
    });
  });
});

describe('applySettings', () => {
  describe('storedSettings', () => {
    it('appliesTheThemeAndTheSaveTimingAndMarksTheStateReady', () => {
      const next = applySettings(initialAppState(clock), {
        ...DEFAULT_MACHINE_SETTINGS,
        theme: 'dark',
        autosaveMinutes: 10,
        saveGapMinutes: 0,
      });
      expect(next).toMatchObject({
        themePreference: 'dark',
        saveTiming: { autosaveMinutes: 10, saveGapMinutes: 0 },
        ready: true,
      });
    });
  });
});

describe('createAppStore', () => {
  describe('defaultState', () => {
    it('holdsTheInitialState', () => {
      expect(createAppStore(clock).getState()).toEqual(initialAppState(clock));
    });
  });
});

describe('updateSetup', () => {
  describe('aChange', () => {
    it('storesTheNewFlow', () => {
      expect(updateSetup(initialAppState(clock), openSetup).setup.kind).toBe(
        SETUP_FLOW_KIND.editing,
      );
    });
  });
  describe('noChange', () => {
    it('returnsTheSameState', () => {
      const state = initialAppState(clock);
      expect(updateSetup(state, (flow) => flow)).toBe(state);
    });
  });
});

describe('showOpenFile', () => {
  describe('anyFile', () => {
    it('showsItsName', () => {
      expect(showOpenFile(initialAppState(clock), 'Plan.folio').fileName).toBe('Plan.folio');
    });
  });
});

describe('showNoFile', () => {
  describe('afterAClose', () => {
    it('showsNoName', () => {
      expect(showNoFile(showOpenFile(initialAppState(clock), 'Plan.folio')).fileName).toBeNull();
    });
  });
});

describe('requestClose', () => {
  describe('noRequestWaiting', () => {
    it('recordsTheTarget', () => {
      expect(requestClose(initialAppState(clock), CLOSE_TARGET.file).closeRequest).toBe(
        CLOSE_TARGET.file,
      );
    });
  });

  describe('aRequestWaiting', () => {
    it('keepsTheFirst', () => {
      const state = requestClose(initialAppState(clock), CLOSE_TARGET.app);
      expect(requestClose(state, CLOSE_TARGET.file)).toBe(state);
    });
  });
});

describe('clearCloseRequest', () => {
  describe('aRequestWaiting', () => {
    it('forgetsIt', () => {
      const state = requestClose(initialAppState(clock), CLOSE_TARGET.app);
      expect(clearCloseRequest(state).closeRequest).toBeNull();
    });
  });

  describe('noRequest', () => {
    it('returnsTheSameState', () => {
      const state = initialAppState(clock);
      expect(clearCloseRequest(state)).toBe(state);
    });
  });
});

describe('saveTimingMs', () => {
  describe('minutes', () => {
    it('becomeMilliseconds', () => {
      expect(saveTimingMs({ autosaveMinutes: 2, saveGapMinutes: 0 })).toEqual({
        autosaveMs: 120_000,
        minGapMs: 0,
      });
    });
  });
});
