// ------------------------------
// lock-guard.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { yearMonth } from '../domain/local-date.js';
import { lockedAmong } from './lock-guard.js';

const JANUARY = yearMonth('2026-01');
const FEBRUARY = yearMonth('2026-02');

describe('lockedAmong', () => {
  describe('someLocked', () => {
    it('returnsOnlyTheLockedOnes', () => {
      expect(lockedAmong([JANUARY, FEBRUARY], [FEBRUARY])).toEqual([FEBRUARY]);
    });
  });

  describe('noneLocked', () => {
    it('returnsNothing', () => {
      expect(lockedAmong([JANUARY], [])).toEqual([]);
    });
  });

  describe('emptyInput', () => {
    it('returnsNothing', () => {
      expect(lockedAmong([], [JANUARY])).toEqual([]);
    });
  });
});
