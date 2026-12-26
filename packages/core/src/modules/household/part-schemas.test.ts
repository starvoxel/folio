// ------------------------------
// part-schemas.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { id } from '../../domain/id.js';
import { TRANSFER_TREATMENT } from './household-account.js';
import { accountSettingsPartSchema } from './part-schemas.js';

describe('accountSettingsPartSchema', () => {
  describe('settingsWrittenBeforeImportsWereCounted', () => {
    it('readAsNeverImported', () => {
      const written = {
        id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
        provider: null,
        includeInAnalysis: true,
        transferTreatment: TRANSFER_TREATMENT.notApplicable,
      };
      expect(accountSettingsPartSchema.parse([written])).toEqual([
        { ...written, importOrder: null },
      ]);
    });
  });
});
