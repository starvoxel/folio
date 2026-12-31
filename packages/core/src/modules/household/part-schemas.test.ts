// ------------------------------
// part-schemas.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { OWN_PROFILE, SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { inventedCategoryId, inventedRuleId } from '#tests/support/invented-rules.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { id } from '../../domain/id.js';
import { TRANSFER_TREATMENT } from './household-account.js';
import { DEFAULT_HOUSEHOLD_PREFERENCES } from './household-preferences.js';
import {
  accountSettingsPartSchema,
  categoriesPartSchema,
  preferencesPartSchema,
  transactionLineSchema,
} from './part-schemas.js';
import { CATEGORY_SET_BY, lineByRule } from './transaction.js';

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

describe('categoriesPartSchema', () => {
  describe('aCategoryWrittenBeforeArchiving', () => {
    it('isNotArchived', () => {
      const written = { id: inventedCategoryId(1), name: 'Food', parentId: null };
      expect(categoriesPartSchema.parse([written])).toEqual([{ ...written, isArchived: false }]);
    });
  });
});

describe('transactionLineSchema', () => {
  const account = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
  const transaction = inventedTransaction(0, account);
  const [line] = transaction.lines;

  describe('aTransactionWrittenBeforeRulesNotesAndBankCategories', () => {
    it('hasNoneOfThem', () => {
      const { note: _note, merchantCategory: _merchantCategory, ...written } = transaction;
      const { ruleId: _ruleId, ...writtenLine } = { ...line };
      expect(transactionLineSchema.parse({ ...written, lines: [writtenLine] })).toEqual(
        transaction,
      );
    });
  });

  describe('aTransactionFromBeforePendingRowsWereImported', () => {
    it('readsAsPosted', () => {
      const { pending, ...before } = transaction;
      expect(transactionLineSchema.parse(before).pending).toBe(pending);
    });
  });

  describe('aLineThatNamesARule', () => {
    it('isReadOnlyWhenTheRuleSetIt', () => {
      const match = { ruleId: inventedRuleId(1), categoryId: inventedCategoryId(1) };
      const byRule = lineByRule(transaction.amount, match);
      const isRead = (changes: object): boolean =>
        transactionLineSchema.safeParse({ ...transaction, lines: [{ ...byRule, ...changes }] })
          .success;
      expect(isRead({})).toBe(true);
      expect(isRead({ ruleId: null })).toBe(false);
      expect(isRead({ setBy: CATEGORY_SET_BY.manual })).toBe(false);
    });
  });
});
