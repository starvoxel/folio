// ------------------------------
// suspicious-checks.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The four local suspicious-transaction checks of import staging (I1.20, I1.21): each reads only the
 * account's existing transactions and the draft, never blocks, and gives a reason.
 */

import { dayNumber, type LocalDate } from '../../../domain/local-date.js';
import { isMoney, money, type Money } from '../../../domain/money.js';
import { merchantKey } from './merchant-key.js';

/** Why a row was flagged. */
export const SUSPICIOUS_CODE = {
  newMerchantLarge: 'newMerchantLarge',
  repeatedCharges: 'repeatedCharges',
  aboveMerchantNorm: 'aboveMerchantNorm',
  foreignCurrency: 'foreignCurrency',
} as const;

/** One of the values of `SUSPICIOUS_CODE`. */
export type SuspiciousCode = (typeof SUSPICIOUS_CODE)[keyof typeof SUSPICIOUS_CODE];

/** The settings the checks read (I1.24); the defaults are plan decision 2. */
export interface SuspiciousThresholds {
  /** The smallest charge a new merchant is flagged for. */
  readonly largeAmount: Money;
  /** How many times the account's median charge a new merchant's charge must also be, to 0.01. */
  readonly largeMultiple: number;
  readonly repeatCount: number;
  readonly repeatWindowDays: number;
  /** How many times the merchant's median charge counts as far above it, to 0.01. */
  readonly normMultiple: number;
  /** How many earlier charges a merchant needs before it has a norm. */
  readonly normMinRows: number;
  /** The account's own currency; any other in a currency column is foreign. */
  readonly homeCurrency: string;
}

/** The thresholds a new budget starts with (plan decision 2). */
export const DEFAULT_SUSPICIOUS_THRESHOLDS: SuspiciousThresholds = {
  largeAmount: money(50_000),
  largeMultiple: 3,
  repeatCount: 3,
  repeatWindowDays: 3,
  normMultiple: 3,
  normMinRows: 4,
  homeCurrency: 'CAD',
};

/** The largest multiple, count and window a household can set; past these a check never trips. */
export const MAX_THRESHOLD = { multiple: 100, count: 100, windowDays: 31 } as const;

const CURRENCY_CODE = /^[A-Z]{3}$/u;

/** Whether each threshold can be used. A multiple is at least 1: below it, usual charges trip. */
const THRESHOLD_FITS: Readonly<
  Record<ThresholdName, (thresholds: SuspiciousThresholds) => boolean>
> = {
  largeAmount: ({ largeAmount }) => isMoney(largeAmount) && largeAmount >= 0,
  largeMultiple: ({ largeMultiple }) => isMultiple(largeMultiple),
  repeatCount: ({ repeatCount }) => isCount(repeatCount, 2, MAX_THRESHOLD.count),
  repeatWindowDays: ({ repeatWindowDays }) =>
    isCount(repeatWindowDays, 0, MAX_THRESHOLD.windowDays),
  normMultiple: ({ normMultiple }) => isMultiple(normMultiple),
  normMinRows: ({ normMinRows }) => isCount(normMinRows, 1, MAX_THRESHOLD.count),
  homeCurrency: ({ homeCurrency }) => CURRENCY_CODE.test(homeCurrency),
};

/** One of the thresholds. */
export type ThresholdName = keyof SuspiciousThresholds;

/**
 * @param value - A threshold multiple.
 * @returns True from 1 to the largest multiple.
 */
function isMultiple(value: number): boolean {
  return value >= 1 && value <= MAX_THRESHOLD.multiple;
}

/**
 * @param value - A count.
 * @param least - The smallest one accepted.
 * @param most - The largest one accepted.
 * @returns True for a whole number between them.
 */
function isCount(value: number, least: number, most: number): boolean {
  return Number.isInteger(value) && value >= least && value <= most;
}

/**
 * Find the thresholds that cannot be used.
 * @param thresholds - The thresholds.
 * @returns The names of the ones out of range; none when all can be used.
 */
export function thresholdProblems(thresholds: SuspiciousThresholds): readonly ThresholdName[] {
  const names = Object.keys(THRESHOLD_FITS) as ThresholdName[];
  return names.filter((name) => !THRESHOLD_FITS[name](thresholds));
}

/** Threshold multiples count in hundredths. */
const MULTIPLE_SCALE = 100;

/** What the checks need to know about a row, staged or already in the file. */
export interface CheckedRow {
  readonly date: LocalDate;
  readonly description: string;
  readonly amount: Money;
  readonly currency: string | null;
}

/** A row being imported, as the checks see it. */
export interface StagedCheckRow extends CheckedRow {
  /** Matches an earlier transaction, so it is that charge again and never adds to a run. */
  readonly isDuplicate: boolean;
}

/** What every check can read, worked out once per staging. */
interface CheckContext {
  readonly thresholds: SuspiciousThresholds;
  /** Twice the median size of the account's earlier charges, or null when it has none. */
  readonly accountMedianTwice: bigint | null;
  /** The sizes of each merchant's earlier charges, smallest first. */
  readonly merchantCharges: ReadonlyMap<string, readonly bigint[]>;
  /** The indexes of staged rows inside a run of repeated charges. */
  readonly repeated: ReadonlySet<number>;
}

type Check = (row: CheckedRow, index: number, context: CheckContext) => boolean;

const CHECKS: Readonly<Record<SuspiciousCode, Check>> = {
  newMerchantLarge: (row, _index, { thresholds, accountMedianTwice, merchantCharges }) =>
    isCharge(row) &&
    accountMedianTwice !== null &&
    !merchantCharges.has(merchantKey(row.description)) &&
    size(row) >= BigInt(thresholds.largeAmount) &&
    compareToMultiple(size(row), thresholds.largeMultiple, accountMedianTwice) >= 0,
  repeatedCharges: (_row, index, { repeated }) => repeated.has(index),
  aboveMerchantNorm: (row, _index, { thresholds, merchantCharges }) => {
    const earlier = merchantCharges.get(merchantKey(row.description)) ?? [];
    return (
      isCharge(row) &&
      earlier.length >= thresholds.normMinRows &&
      compareToMultiple(size(row), thresholds.normMultiple, medianTwice(earlier)) > 0
    );
  },
  foreignCurrency: (row, _index, { thresholds }) =>
    row.currency !== null &&
    row.currency.trim().toUpperCase() !== thresholds.homeCurrency.toUpperCase(),
};

/**
 * Run every check on the staged rows. The new-merchant and merchant-norm checks need earlier
 * charges to measure against, so they stay quiet on a first import; the repeat and currency checks
 * need no history.
 * @param staged - The rows being imported.
 * @param earlier - The account's transactions already in the file.
 * @param thresholds - The household's thresholds.
 * @returns For each staged row, in order, the codes of the checks it tripped.
 */
export function flagSuspicious(
  staged: readonly StagedCheckRow[],
  earlier: readonly CheckedRow[],
  thresholds: SuspiciousThresholds,
): readonly (readonly SuspiciousCode[])[] {
  const charges = earlier.filter(isCharge);
  const sizes = charges.map(size).sort(compareBigInt);
  const context: CheckContext = {
    thresholds,
    accountMedianTwice: sizes.length === 0 ? null : medianTwice(sizes),
    merchantCharges: chargesByMerchant(charges),
    repeated: repeatedIndexes(staged, charges, thresholds),
  };
  const codes = Object.values(SUSPICIOUS_CODE);
  return staged.map((row, index) => codes.filter((code) => CHECKS[code](row, index, context)));
}

/**
 * Tell whether a row is money out.
 * @param row - The row.
 * @returns True for a negative amount.
 */
function isCharge(row: CheckedRow): boolean {
  return row.amount < 0;
}

/**
 * The size of a charge, as a BigInt so multiplying by a threshold can never lose precision.
 * @param row - The row.
 * @returns The absolute amount in cents.
 */
function size(row: CheckedRow): bigint {
  return BigInt(Math.abs(row.amount));
}

/**
 * Compare a charge with a multiple of a median, the multiple counted in hundredths so a fraction
 * such as 2.5 compares exactly. A multiple too large to count is never reached.
 * @param charge - The charge's size.
 * @param multiple - The threshold multiple.
 * @param medianTwiceValue - Twice the median.
 * @returns Negative, zero or positive as the charge is below, at or above the multiple.
 */
function compareToMultiple(charge: bigint, multiple: number, medianTwiceValue: bigint): number {
  const scaled = Math.round(multiple * MULTIPLE_SCALE);
  return Number.isFinite(scaled)
    ? compareBigInt(charge * 2n * BigInt(MULTIPLE_SCALE), BigInt(scaled) * medianTwiceValue)
    : -1;
}

/**
 * Order two BigInts, smallest first.
 * @param left - The first value.
 * @param right - The second value.
 * @returns A negative, zero or positive number.
 */
function compareBigInt(left: bigint, right: bigint): number {
  return left < right ? -1 : Number(left > right);
}

/**
 * Twice the median, so an even count's median needs no fraction.
 * @param sorted - The values, smallest first; at least one.
 * @returns Twice the median.
 */
function medianTwice(sorted: readonly bigint[]): bigint {
  const upper = sorted[Math.floor(sorted.length / 2)] ?? 0n;
  const lower = sorted[Math.floor((sorted.length - 1) / 2)] ?? 0n;
  return upper + lower;
}

/**
 * Group earlier charges by merchant.
 * @param charges - The account's earlier charges.
 * @returns Each merchant's charge sizes, smallest first.
 */
function chargesByMerchant(charges: readonly CheckedRow[]): ReadonlyMap<string, readonly bigint[]> {
  const groups = new Map<string, bigint[]>();
  for (const row of charges) {
    const key = merchantKey(row.description);
    const sizes = groups.get(key) ?? [];
    sizes.push(size(row));
    groups.set(key, sizes);
  }
  return new Map([...groups].map(([key, sizes]) => [key, sizes.sort(compareBigInt)]));
}

/**
 * Find staged charges that fall in a run: at least `repeatCount` charges from one merchant, earlier
 * or staged, whose dates span no more than `repeatWindowDays` days. A staged duplicate is left out,
 * since its earlier copy already counts.
 * @param staged - The rows being imported.
 * @param charges - The account's earlier charges.
 * @param thresholds - The household's thresholds.
 * @returns The indexes of the staged rows in such a run.
 */
function repeatedIndexes(
  staged: readonly StagedCheckRow[],
  charges: readonly CheckedRow[],
  thresholds: SuspiciousThresholds,
): ReadonlySet<number> {
  const byMerchant = new Map<string, { day: number; index: number | null }[]>();
  const add = (row: CheckedRow, index: number | null): void => {
    const key = merchantKey(row.description);
    const entries = byMerchant.get(key) ?? [];
    entries.push({ day: dayNumber(row.date), index });
    byMerchant.set(key, entries);
  };
  charges.forEach((row) => {
    add(row, null);
  });
  staged.forEach((row, index) => {
    if (isCharge(row) && !row.isDuplicate) {
      add(row, index);
    }
  });
  const repeated = new Set<number>();
  for (const entries of byMerchant.values()) {
    entries.sort((left, right) => left.day - right.day);
    let end = 0;
    for (let start = 0; start < entries.length; start += 1) {
      const startDay = entries[start]?.day ?? 0;
      end = Math.max(end, start);
      while (
        end + 1 < entries.length &&
        (entries[end + 1]?.day ?? 0) - startDay <= thresholds.repeatWindowDays
      ) {
        end += 1;
      }
      if (end - start + 1 >= thresholds.repeatCount) {
        entries.slice(start, end + 1).forEach(({ index }) => {
          if (index !== null) {
            repeated.add(index);
          }
        });
      }
    }
  }
  return repeated;
}
