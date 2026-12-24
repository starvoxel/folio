// ------------------------------
// account-text.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  BALANCE_KIND,
  BALANCE_SOURCE,
  BUNDLED_PROFILES,
  id,
  localDate,
  money,
  TRANSFER_TREATMENT,
  type Account,
  type AccountDetail,
} from '@folio/core';
import { describe, expect, it } from 'vitest';

import { accountTexts } from './account-text.js';
import { ACCOUNTS_TEXT } from './accounts-messages.js';

const card: Account = {
  id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002'),
  name: 'Visa',
  type: 'creditCard',
  owners: [],
  archivePeriods: [],
  startingBalance: null,
};

/**
 * @param changes - What differs from an active card with no balance known.
 * @returns The detail.
 */
function detailWith(changes: Partial<AccountDetail>): AccountDetail {
  return {
    type: 'creditCard',
    household: { provider: null, includeInAnalysis: true, transferTreatment: 'notApplicable' },
    archived: false,
    balance: { kind: BALANCE_KIND.unknown },
    coveredThrough: null,
    ...changes,
  };
}

describe('accountTexts', () => {
  describe('aCreditCardOwingMoney', () => {
    it('labelsItAmountOwedAndShowsItPositive', () => {
      const texts = accountTexts({
        account: card,
        profile: null,
        detail: detailWith({
          balance: {
            kind: BALANCE_KIND.known,
            amount: money(-30_000),
            asOf: localDate('2026-12-01'),
            basedOn: BALANCE_SOURCE.csv,
          },
        }),
      });
      expect(texts.balanceLabel).toBe(ACCOUNTS_TEXT.amountOwed);
      expect(texts.balance).toBe(ACCOUNTS_TEXT.balanceAsOf('$300.00', 'December 1, 2026'));
    });
  });

  describe('anUndatedStartingBalance', () => {
    it('saysItIsDatedAtTheFirstImport', () => {
      const texts = accountTexts({
        account: { ...card, type: 'chequing' },
        profile: null,
        detail: detailWith({
          balance: {
            kind: BALANCE_KIND.known,
            amount: money(5_000),
            asOf: null,
            basedOn: BALANCE_SOURCE.starting,
          },
        }),
      });
      expect(texts.balance).toBe(ACCOUNTS_TEXT.balanceStarting('$50.00'));
    });
  });

  describe('noBalanceKnown', () => {
    it('saysSo', () => {
      expect(accountTexts({ account: card, profile: null, detail: detailWith({}) }).balance).toBe(
        ACCOUNTS_TEXT.balanceUnknown,
      );
    });
  });

  describe('noHouseholdSettings', () => {
    it('saysTheHouseholdFactsAreNotTracked', () => {
      const texts = accountTexts({
        account: card,
        profile: null,
        detail: detailWith({ household: null }),
      });
      expect([texts.provider, texts.analysis, texts.treatment]).toEqual([
        ACCOUNTS_TEXT.notTracked,
        ACCOUNTS_TEXT.notTracked,
        ACCOUNTS_TEXT.notTracked,
      ]);
    });
  });

  describe('aProvider', () => {
    it('isShownByItsProfilesNameOrAsTyped', () => {
      const [profile] = BUNDLED_PROFILES;
      const textsWith = (matched: typeof profile | null, provider: string | null): string =>
        accountTexts({
          account: card,
          profile: matched ?? null,
          detail: detailWith({
            household: {
              provider,
              includeInAnalysis: true,
              transferTreatment: TRANSFER_TREATMENT.notApplicable,
            },
          }),
        }).provider;
      expect(textsWith(profile, profile?.id ?? null)).toBe(profile?.name);
      expect(textsWith(null, 'Maple Bank')).toBe('Maple Bank');
    });
  });

  describe('noProviderAndNoTransactions', () => {
    it('saysNoneAndNoData', () => {
      const texts = accountTexts({ account: card, profile: null, detail: detailWith({}) });
      expect(texts.provider).toBe(ACCOUNTS_TEXT.noProvider);
      expect(texts.dataThrough).toBe(ACCOUNTS_TEXT.noData);
    });
  });

  describe('anArchivedAccount', () => {
    it('saysItIsArchived', () => {
      expect(
        accountTexts({ account: card, profile: null, detail: detailWith({ archived: true }) })
          .status,
      ).toBe(ACCOUNTS_TEXT.status(ACCOUNTS_TEXT.statusArchived));
    });
  });
});
