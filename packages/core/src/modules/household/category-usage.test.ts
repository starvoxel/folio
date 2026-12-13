// ------------------------------
// category-usage.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { fixedClock } from '../../domain/clock.js';
import { localDate } from '../../domain/local-date.js';
import { categoriesInUse } from './category-usage.js';
import { createBudget } from '../../budget/model.js';

describe('categoriesInUse', () => {
  describe('aModelThatNothingRefersToACategoryIn', () => {
    it('isEmpty', () => {
      const model = createBudget('x', fixedClock(localDate('2026-11-29')));
      expect(categoriesInUse(model).size).toBe(0);
    });
  });
});
