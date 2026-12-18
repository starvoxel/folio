// ------------------------------
// merchant-key.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { merchantKey } from './merchant-key.js';

describe('merchantKey', () => {
  describe('caseAndSpacing', () => {
    it('matchesTheSameMerchant', () => {
      expect(merchantKey(' Corner  CAFE ')).toBe(merchantKey('corner cafe'));
    });
  });

  describe('emptyInput', () => {
    it('returnsEmpty', () => {
      expect(merchantKey('')).toBe('');
    });
  });
});
