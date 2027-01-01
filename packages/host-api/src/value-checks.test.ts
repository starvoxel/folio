// ------------------------------
// value-checks.test.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { SAVE_TRIGGER } from './core-events.js';
import { knownValue } from './value-checks.js';

describe('knownValue', () => {
  describe('aValueOfTheConstant', () => {
    it('returnsIt', () => {
      expect(knownValue(SAVE_TRIGGER, SAVE_TRIGGER.manual)).toBe(SAVE_TRIGGER.manual);
    });
  });

  describe('anythingElse', () => {
    it('returnsNothing', () => {
      expect(['nope', 3, null, undefined].map((value) => knownValue(SAVE_TRIGGER, value))).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
      ]);
    });
  });
});
