// ------------------------------
// header-matching.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { findColumn, foldHeader } from './header-matching.js';

describe('foldHeader', () => {
  describe('mixedCaseAndSpaces', () => {
    it('returnsLowerCaseWithSingleSpaces', () => {
      expect(foldHeader('  Posted\t  DATE ')).toBe('posted date');
    });
  });

  describe('emptyInput', () => {
    it('returnsEmpty', () => {
      expect(foldHeader('')).toBe('');
    });
  });
});

describe('findColumn', () => {
  describe('foldedMatch', () => {
    it('returnsTheFirstIndex', () => {
      expect(findColumn(['Date', ' amount ', 'Amount'], 'AMOUNT')).toBe(1);
    });
  });

  describe('noMatch', () => {
    it('returnsUndefined', () => {
      expect(findColumn(['Date'], 'Amount')).toBeUndefined();
    });
  });

  describe('emptyHeader', () => {
    it('returnsUndefined', () => {
      expect(findColumn([], 'Amount')).toBeUndefined();
    });
  });
});
