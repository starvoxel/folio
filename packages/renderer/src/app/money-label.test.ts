// ------------------------------
// money-label.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { money, ZERO_MONEY } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { formatMoney } from './money-label.js';

describe('formatMoney', () => {
  describe('aLargeAmount', () => {
    it('groupsThousands', () => {
      expect(formatMoney(money(123_456_789))).toBe('$1,234,567.89');
    });
  });

  describe('aNegativeAmount', () => {
    it('putsTheSignBeforeTheSymbol', () => {
      expect(formatMoney(money(-1_200))).toBe('-$12.00');
    });
  });

  describe('zero', () => {
    it('showsZeroDollars', () => {
      expect(formatMoney(ZERO_MONEY)).toBe('$0.00');
    });
  });

  describe('anAmountUnderAThousand', () => {
    it('hasNoSeparator', () => {
      expect(formatMoney(money(99_999))).toBe('$999.99');
    });
  });
});
