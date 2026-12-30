// ------------------------------
// suspicious-checks.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { localDate } from '../../../domain/local-date.js';
import { money } from '../../../domain/money.js';
import {
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  SUSPICIOUS_CODE,
  MAX_THRESHOLD,
  flagSuspicious,
  thresholdProblems,
  type StagedCheckRow,
  type SuspiciousThresholds,
} from './suspicious-checks.js';

/**
 * Build a row for the checks.
 * @param date - The date, `YYYY-MM-DD`.
 * @param description - The merchant.
 * @param cents - The amount; negative is a charge.
 * @param currency - The currency column's value, if any.
 * @returns The row.
 */
function row(
  date: string,
  description: string,
  cents: number,
  currency: string | null = null,
): StagedCheckRow {
  return { date: localDate(date), description, amount: money(cents), currency, isDuplicate: false };
}

const T = DEFAULT_SUSPICIOUS_THRESHOLDS;
// An account whose usual charge is $20, with four earlier visits to the grocer.
const HISTORY = [
  row('2026-01-02', 'Grocer', -2_000),
  row('2026-01-09', 'Grocer', -2_000),
  row('2026-01-16', 'Grocer', -2_000),
  row('2026-01-23', 'Grocer', -2_000),
  row('2026-01-25', 'Cafe', -500),
];

describe('flagSuspicious', () => {
  describe('newMerchantWithALargeCharge', () => {
    it('flagsNewMerchantLarge', () => {
      expect(flagSuspicious([row('2026-02-01', 'Jeweller', -60_000)], HISTORY, T)).toEqual([
        [SUSPICIOUS_CODE.newMerchantLarge],
      ]);
    });
  });

  describe('newMerchantBelowTheLargeAmount', () => {
    it('flagsNothing', () => {
      expect(flagSuspicious([row('2026-02-01', 'Bakery', -4_000)], HISTORY, T)).toEqual([[]]);
    });
  });

  describe('newMerchantLargeButNoHistory', () => {
    it('flagsNothing', () => {
      expect(flagSuspicious([row('2026-02-01', 'Jeweller', -60_000)], [], T)).toEqual([[]]);
    });
  });

  describe('threeChargesWithinTheWindow', () => {
    it('flagsEachAsRepeated', () => {
      const staged = [
        row('2026-02-01', 'Streaming', -1_000),
        row('2026-02-02', 'Streaming', -1_000),
        row('2026-02-04', 'Streaming', -1_000),
      ];
      expect(flagSuspicious(staged, HISTORY, T)).toEqual([
        [SUSPICIOUS_CODE.repeatedCharges],
        [SUSPICIOUS_CODE.repeatedCharges],
        [SUSPICIOUS_CODE.repeatedCharges],
      ]);
    });
  });

  describe('threeChargesSpreadWider', () => {
    it('flagsNothing', () => {
      const staged = [
        row('2026-02-01', 'Streaming', -1_000),
        row('2026-02-03', 'Streaming', -1_000),
        row('2026-02-05', 'Streaming', -1_000),
      ];
      expect(flagSuspicious(staged, HISTORY, T)).toEqual([[], [], []]);
    });
  });

  describe('repeatCompletedByEarlierCharges', () => {
    it('flagsTheStagedCharges', () => {
      const staged = [row('2026-01-24', 'Grocer', -2_000), row('2026-01-26', 'Grocer', -2_000)];
      expect(flagSuspicious(staged, HISTORY, T)).toEqual([
        [SUSPICIOUS_CODE.repeatedCharges],
        [SUSPICIOUS_CODE.repeatedCharges],
      ]);
    });
  });

  describe('stagedDuplicateOfAnEarlierCharge', () => {
    it('doesNotCountTowardsARun', () => {
      const earlier = [row('2026-11-28', 'Cafe', -450)];
      const staged = [
        { ...row('2026-11-28', 'Cafe', -450), isDuplicate: true },
        row('2026-11-30', 'Cafe', -450),
      ];
      expect(flagSuspicious(staged, earlier, T)).toEqual([[], []]);
    });
  });

  describe('chargeFarAboveTheMerchantNorm', () => {
    it('flagsAboveMerchantNorm', () => {
      expect(flagSuspicious([row('2026-02-10', 'Grocer', -6_001)], HISTORY, T)).toEqual([
        [SUSPICIOUS_CODE.aboveMerchantNorm],
      ]);
    });
  });

  describe('chargeAtTheMerchantNormLimit', () => {
    it('flagsNothing', () => {
      expect(flagSuspicious([row('2026-02-10', 'Grocer', -6_000)], HISTORY, T)).toEqual([[]]);
    });
  });

  describe('fractionalNormMultiple', () => {
    it('flagsOnlyChargesAboveIt', () => {
      const thresholds = { ...T, normMultiple: 2.5 };
      const staged = [row('2026-02-10', 'Grocer', -5_000), row('2026-02-20', 'Grocer', -5_001)];
      expect(flagSuspicious(staged, HISTORY, thresholds)).toEqual([
        [],
        [SUSPICIOUS_CODE.aboveMerchantNorm],
      ]);
    });
  });

  describe('fractionalLargeMultiple', () => {
    it('flagsOnlyChargesReachingIt', () => {
      const thresholds = { ...T, largeAmount: money(1_000), largeMultiple: 2.5 };
      const staged = [row('2026-02-01', 'Jeweller', -4_999), row('2026-02-20', 'Florist', -5_000)];
      expect(flagSuspicious(staged, HISTORY, thresholds)).toEqual([
        [],
        [SUSPICIOUS_CODE.newMerchantLarge],
      ]);
    });
  });

  describe('multipleNotAFiniteNumber', () => {
    it('flagsNothing', () => {
      const thresholds = { ...T, largeMultiple: Number.NaN, normMultiple: Infinity };
      const staged = [row('2026-02-01', 'Jeweller', -60_000), row('2026-02-20', 'Grocer', -9_000)];
      expect(flagSuspicious(staged, HISTORY, thresholds)).toEqual([[], []]);
    });
  });

  describe('multipleTooLargeToScale', () => {
    it('flagsNothing', () => {
      const thresholds = { ...T, largeMultiple: Number.MAX_VALUE, normMultiple: Number.MAX_VALUE };
      const staged = [row('2026-02-01', 'Jeweller', -60_000), row('2026-02-20', 'Grocer', -9_000)];
      expect(flagSuspicious(staged, HISTORY, thresholds)).toEqual([[], []]);
    });
  });

  describe('merchantWithTooFewEarlierCharges', () => {
    it('flagsNothing', () => {
      expect(flagSuspicious([row('2026-02-10', 'Cafe', -9_000)], HISTORY, T)).toEqual([[]]);
    });
  });

  describe('foreignCurrency', () => {
    it('flagsForeignCurrency', () => {
      expect(flagSuspicious([row('2026-02-10', 'Cafe', -500, 'usd')], HISTORY, T)).toEqual([
        [SUSPICIOUS_CODE.foreignCurrency],
      ]);
    });
  });

  describe('homeCurrency', () => {
    it('flagsNothing', () => {
      expect(flagSuspicious([row('2026-02-10', 'Cafe', -500, 'cad ')], HISTORY, T)).toEqual([[]]);
    });
  });

  describe('moneyIn', () => {
    it('flagsNothing', () => {
      expect(flagSuspicious([row('2026-02-10', 'Lottery', 900_000)], HISTORY, T)).toEqual([[]]);
    });
  });

  describe('emptyInput', () => {
    it('returnsNoFlags', () => {
      expect(flagSuspicious([], HISTORY, T)).toEqual([]);
    });
  });
});

describe('thresholdProblems', () => {
  describe('theDefaultsAndTheLimits', () => {
    it('canAllBeUsed', () => {
      expect(thresholdProblems(T)).toEqual([]);
      const largest: SuspiciousThresholds = {
        ...T,
        largeMultiple: MAX_THRESHOLD.multiple,
        repeatCount: MAX_THRESHOLD.count,
        repeatWindowDays: MAX_THRESHOLD.windowDays,
        normMultiple: MAX_THRESHOLD.multiple,
        normMinRows: MAX_THRESHOLD.count,
      };
      expect(thresholdProblems(largest)).toEqual([]);
    });
  });

  describe('valuesOutOfRange', () => {
    it('areEachNamed', () => {
      const bad: readonly Partial<SuspiciousThresholds>[] = [
        { largeAmount: money(-1) },
        { largeMultiple: Number.NaN },
        { repeatCount: 1 },
        { repeatWindowDays: MAX_THRESHOLD.windowDays + 1 },
        { normMultiple: MAX_THRESHOLD.multiple + 0.01 },
        { normMinRows: 1.5 },
        { homeCurrency: 'cad' },
      ];
      for (const change of bad) {
        expect(thresholdProblems({ ...T, ...change })).toEqual(Object.keys(change));
      }
    });
  });
});
