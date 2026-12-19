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
  showOpenFile,
  updateSetup,
} from './app-state.js';

const clock = fixedClock(localDate('2026-11-13'));

describe('initialAppState', () => {
  describe('defaultState', () => {
    it('startsOnOverviewInTheCurrentMonthNotReady', () => {
      expect(initialAppState(clock)).toEqual({
        page: 'overview',
        themePreference: 'system',
        fileName: 'Household 2026.folio',
        hasUnsavedChanges: false,
        month: '2026-11',
        ready: false,
        setup: SETUP_CLOSED,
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
    it('appliesTheThemeAndMarksTheStateReady', () => {
      const next = applySettings(initialAppState(clock), {
        ...DEFAULT_MACHINE_SETTINGS,
        theme: 'dark',
      });
      expect(next).toMatchObject({ themePreference: 'dark', ready: true });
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
    it('showsItsNameWithNothingUnsaved', () => {
      const state = showOpenFile(
        { ...initialAppState(clock), hasUnsavedChanges: true },
        'Plan.folio',
      );
      expect(state.fileName).toBe('Plan.folio');
      expect(state.hasUnsavedChanges).toBe(false);
    });
  });
});
