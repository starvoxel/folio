// ------------------------------
// test-ids.test.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { testIds } from '../../app/test-ids.js';
import { accountFieldIds, householdIds } from './test-ids.js';

const KEBAB = /^[a-z]+(-[a-z0-9]+)*$/u;

/**
 * @param ids - A table of ids, which may hold further tables.
 * @returns Every fixed id in it.
 */
function fixedIds(ids: object): readonly string[] {
  return Object.values(ids).flatMap((value: unknown) => {
    if (typeof value === 'string') {
      return [value];
    }
    return typeof value === 'object' && value !== null ? fixedIds(value) : [];
  });
}

describe('householdIds', () => {
  describe('everyId', () => {
    it('isLowerCaseKebabCaseAndSharedWithNothingInTheApp', () => {
      const ids = [
        ...fixedIds(householdIds),
        ...fixedIds(accountFieldIds(testIds.setup.accountForm.moduleField)),
        ...fixedIds(testIds),
      ];
      expect(ids.filter((id) => !KEBAB.test(id))).toEqual([]);
      expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    });
  });
});
