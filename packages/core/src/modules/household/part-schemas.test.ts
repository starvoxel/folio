// ------------------------------
// part-schemas.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { OWN_PROFILE, SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { id } from '../../domain/id.js';
import { TRANSFER_TREATMENT } from './household-account.js';
import { DEFAULT_HOUSEHOLD_PREFERENCES } from './household-preferences.js';
import { accountSettingsPartSchema, preferencesPartSchema } from './part-schemas.js';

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

describe('preferencesPartSchema', () => {
  describe('preferencesWrittenBeforeTheImportSettings', () => {
    it('readWithTheirDefaults', () => {
      const { transferWindowDays } = DEFAULT_HOUSEHOLD_PREFERENCES;
      expect(preferencesPartSchema.parse({ transferWindowDays })).toEqual(
        DEFAULT_HOUSEHOLD_PREFERENCES,
      );
    });
  });

  describe('aProfileTheHouseholdDidNotMake', () => {
    it('isRefused', () => {
      const withProfile = (profile: unknown): unknown => ({
        ...DEFAULT_HOUSEHOLD_PREFERENCES,
        providerProfiles: [profile],
      });
      expect(preferencesPartSchema.safeParse(withProfile(OWN_PROFILE)).success).toBe(true);
      expect(preferencesPartSchema.safeParse(withProfile(SIGNED_PROFILE)).success).toBe(false);
    });
  });
});
