// ------------------------------
// drop-outcome.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { fixedClock, localDate } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { initialAppState, showOpenFile, updateSetup } from '../../../app/app-state.js';
import { openSetup } from '../../../setup/setup-flow.js';
import { DROP_OUTCOME, dropOutcome } from './drop-outcome.js';
import { openImport } from './import-request.js';

const closed = initialAppState(fixedClock(localDate('2026-12-26')));
const opened = showOpenFile(closed, 'Household.folio');

describe('dropOutcome', () => {
  describe('anOpenBudget', () => {
    it('importsWithOrWithoutTheImportDialog', () => {
      expect(dropOutcome(opened)).toBe(DROP_OUTCOME.import);
      expect(dropOutcome(openImport(opened))).toBe(DROP_OUTCOME.import);
    });
  });

  describe('noBudget', () => {
    it('importsNothing', () => {
      expect(dropOutcome(closed)).toBe(DROP_OUTCOME.noBudget);
    });
  });

  describe('theSetupDialog', () => {
    it('isBusyWhetherOrNotABudgetIsOpen', () => {
      expect(dropOutcome(updateSetup(closed, openSetup))).toBe(DROP_OUTCOME.busy);
      expect(dropOutcome(updateSetup(opened, openSetup))).toBe(DROP_OUTCOME.busy);
    });
  });
});
