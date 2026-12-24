// ------------------------------
// threshold-form.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The suspicious-check limits as the person types them, and back to the household's settings. */

import {
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  err,
  moneyToDecimalString,
  ok,
  parseMoney,
  thresholdProblems,
  type Result,
  type SuspiciousThresholds,
  type ThresholdName,
} from '@folio/core';

/** What is typed in each field. */
export type ThresholdFields = Readonly<Record<ThresholdName, string>>;

/**
 * Write the limits as the form shows them.
 * @param thresholds - The household's limits.
 * @returns The text of each field.
 */
export function thresholdFields(thresholds: SuspiciousThresholds): ThresholdFields {
  return {
    largeAmount: moneyToDecimalString(thresholds.largeAmount),
    largeMultiple: String(thresholds.largeMultiple),
    repeatCount: String(thresholds.repeatCount),
    repeatWindowDays: String(thresholds.repeatWindowDays),
    normMultiple: String(thresholds.normMultiple),
    normMinRows: String(thresholds.normMinRows),
    homeCurrency: thresholds.homeCurrency,
  };
}

/**
 * @param text - What was typed.
 * @returns The number, or NaN when it is not one; an empty field is not zero.
 */
function numberOf(text: string): number {
  return text.trim() === '' ? Number.NaN : Number(text);
}

/**
 * Read the form.
 * @param fields - The text of each field.
 * @returns The limits, or the fields that cannot be used.
 */
export function readThresholdFields(
  fields: ThresholdFields,
): Result<SuspiciousThresholds, readonly ThresholdName[]> {
  const largeAmount = parseMoney(fields.largeAmount.trim());
  const thresholds = {
    largeMultiple: numberOf(fields.largeMultiple),
    repeatCount: numberOf(fields.repeatCount),
    repeatWindowDays: numberOf(fields.repeatWindowDays),
    normMultiple: numberOf(fields.normMultiple),
    normMinRows: numberOf(fields.normMinRows),
    homeCurrency: fields.homeCurrency.trim().toUpperCase(),
  };
  if (!largeAmount.ok) {
    const others = thresholdProblems({ ...DEFAULT_SUSPICIOUS_THRESHOLDS, ...thresholds });
    return err(['largeAmount', ...others]);
  }
  const read = { ...thresholds, largeAmount: largeAmount.value };
  const problems = thresholdProblems(read);
  return problems.length === 0 ? ok(read) : err(problems);
}
