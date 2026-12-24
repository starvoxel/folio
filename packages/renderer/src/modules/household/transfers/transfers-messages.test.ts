// ------------------------------
// transfers-messages.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------
import { FAILURE, yearMonth } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { transferRefusalText } from './transfers-messages.js';

describe('transferRefusalText', () => {
  describe('closedMonths', () => {
    it('areNamedWithTheRightVerb', () => {
      const months = [yearMonth('2026-10'), yearMonth('2026-11')] as const;
      const both = transferRefusalText({ code: FAILURE.monthLocked, months });
      expect(both).toMatch(/^October 2026 and November 2026 are closed/u);
      const one = transferRefusalText({ code: FAILURE.monthLocked, months: [months[0]] });
      expect(one).toMatch(/^October 2026 is closed/u);
    });
  });
});
