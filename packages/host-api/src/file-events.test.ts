// ------------------------------
// file-events.test.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { CORE_EVENT_KIND } from './core-events.js';
import { FILE_EVENT_KIND } from './file-events.js';
import { HOUSEHOLD_EVENT_KIND } from './modules/household-events.js';

describe('FILE_EVENT_KIND', () => {
  describe('theEventsOfEachModule', () => {
    it('hidesNoneBehindAnotherOfTheSameName', () => {
      const own = [CORE_EVENT_KIND, HOUSEHOLD_EVENT_KIND].flatMap((kinds) => Object.keys(kinds));
      expect(own.toSorted()).toEqual(Object.keys(FILE_EVENT_KIND).toSorted());
    });
  });
});
