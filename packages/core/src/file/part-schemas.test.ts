// ------------------------------
// part-schemas.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { settingsPartSchema } from './part-schemas.js';

/**
 * @param completedSteps - The finished setup steps.
 * @returns A settings part recording them.
 */
function settingsWith(completedSteps: readonly string[]): unknown {
  return { name: 'Home', createdOn: '2026-12-24', setup: { completedSteps }, enabledModules: [] };
}

describe('settingsPartSchema', () => {
  describe('aStepOfAModuleThisAppDoesNotKnow', () => {
    it('isKept', () => {
      expect(settingsPartSchema.parse(settingsWith(['accounts', 'trees'])).setup).toEqual({
        completedSteps: ['accounts', 'trees'],
      });
    });
  });

  describe('aStepThatIsNotAName', () => {
    it('isRefused', () => {
      expect(settingsPartSchema.safeParse(settingsWith(['Not a name'])).success).toBe(false);
    });
  });
});
