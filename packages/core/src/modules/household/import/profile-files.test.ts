// ------------------------------
// profile-files.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  DEBIT_CREDIT_PROFILE,
  SIGNED_PROFILE,
} from '../../../../../../tests/support/csv-import-profiles.js';
import { PROFILE_FILE_PROBLEM, loadProfileFiles } from './profile-files.js';

describe('loadProfileFiles', () => {
  describe('validFiles', () => {
    it('returnsTheProfilesInNameOrder', () => {
      const loaded = loadProfileFiles([
        { name: 'b.json', data: SIGNED_PROFILE },
        { name: 'a.json', data: DEBIT_CREDIT_PROFILE },
      ]);
      expect(loaded).toEqual({ profiles: [DEBIT_CREDIT_PROFILE, SIGNED_PROFILE], problems: [] });
    });
  });

  describe('invalidFile', () => {
    it('skipsItAndNamesWhereItFailed', () => {
      const loaded = loadProfileFiles([
        { name: 'good.json', data: SIGNED_PROFILE },
        { name: 'bad.json', data: { ...SIGNED_PROFILE, version: 2 } },
      ]);
      expect(loaded).toEqual({
        profiles: [SIGNED_PROFILE],
        problems: [
          {
            name: 'bad.json',
            code: PROFILE_FILE_PROBLEM.invalid,
            issues: [expect.objectContaining({ path: 'version' })],
          },
        ],
      });
    });
  });

  describe('duplicateId', () => {
    it('keepsTheFirstByName', () => {
      const loaded = loadProfileFiles([
        { name: 'z.json', data: { ...SIGNED_PROFILE, name: 'Later' } },
        { name: 'a.json', data: SIGNED_PROFILE },
      ]);
      expect(loaded).toEqual({
        profiles: [SIGNED_PROFILE],
        problems: [{ name: 'z.json', code: PROFILE_FILE_PROBLEM.duplicateId, issues: [] }],
      });
    });
  });

  describe('emptyInput', () => {
    it('returnsNothing', () => {
      expect(loadProfileFiles([])).toEqual({ profiles: [], problems: [] });
    });
  });
});
