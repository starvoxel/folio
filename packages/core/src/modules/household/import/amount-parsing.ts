// ------------------------------
// amount-parsing.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Reads an amount cell into `Money` without a float, and applies a profile's sign direction so
 * money in is positive, as `account-balance.ts` counts it.
 */

import {
  ZERO_MONEY,
  negateMoney,
  parseMoney,
  subtractMoney,
  type Money,
} from '../../../domain/money.js';
import { err, ok, type Result } from '../../../support/result.js';
import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { MONEY_OUT_SIGN } from './provider-profile.js';

/** Why an amount cell could not be read. */
export type AmountCellFailure =
  typeof IMPORT_FAILURE_CODE.badAmount | typeof IMPORT_FAILURE_CODE.tooManyDecimals;

/** One of the values of `MONEY_OUT_SIGN`. */
export type MoneyOutSign = (typeof MONEY_OUT_SIGN)[keyof typeof MONEY_OUT_SIGN];

const THOUSANDS_GROUP = 3;

/**
 * Read an amount cell: a sign, a `$`, thousands commas and brackets for a negative are allowed
 * around a plain decimal. More than two decimals is refused, never rounded (plan decision 1).
 * @param text - The cell.
 * @returns The amount as written, null for an empty cell, or why it could not be read.
 */
export function parseAmountCell(text: string): Result<Money | null, AmountCellFailure> {
  let rest = text.trim();
  if (rest === '') {
    return ok(null);
  }
  let isNegative = false;
  if (rest.startsWith('(') && rest.endsWith(')')) {
    isNegative = true;
    rest = rest.slice(1, -1).trim();
  }
  rest = stripPrefix(rest, '$');
  if (rest.startsWith('-') || rest.startsWith('+')) {
    if (isNegative) {
      return err(IMPORT_FAILURE_CODE.badAmount);
    }
    isNegative = rest.startsWith('-');
    rest = stripPrefix(rest.slice(1), '$');
  }
  const digits = removeThousands(rest);
  if (digits === null || digits.startsWith('-') || digits.startsWith('+')) {
    return err(IMPORT_FAILURE_CODE.badAmount);
  }
  const parsed = parseMoney(digits);
  if (!parsed.ok) {
    return err(
      parsed.error.code === IMPORT_FAILURE_CODE.tooManyDecimals
        ? IMPORT_FAILURE_CODE.tooManyDecimals
        : IMPORT_FAILURE_CODE.badAmount,
    );
  }
  return ok(isNegative ? negateMoney(parsed.value) : parsed.value);
}

/**
 * Turn a signed column's amount into one where money in is positive.
 * @param value - The amount as the file writes it.
 * @param moneyOut - Which sign the profile says means money out.
 * @returns The amount with money in positive.
 */
export function applyMoneyOutSign(value: Money, moneyOut: MoneyOutSign): Money {
  return moneyOut === MONEY_OUT_SIGN.negative ? value : negateMoney(value);
}

/**
 * Combine a debit and a credit cell. The column says the direction, so a sign written in either
 * is ignored; an empty cell counts as zero.
 * @param debit - The money out, or null when empty.
 * @param credit - The money in, or null when empty.
 * @returns Credit minus debit, or null when both cells are empty.
 */
export function debitCreditAmount(debit: Money | null, credit: Money | null): Money | null {
  if (debit === null && credit === null) {
    return null;
  }
  return subtractMoney(absolute(credit), absolute(debit));
}

/**
 * The size of an amount, with an empty cell as zero.
 * @param value - The amount, or null.
 * @returns Its absolute value.
 */
function absolute(value: Money | null): Money {
  if (value === null) {
    return ZERO_MONEY;
  }
  return value < 0 ? negateMoney(value) : value;
}

/**
 * Remove one leading occurrence of a prefix.
 * @param text - The text.
 * @param prefix - The prefix.
 * @returns The text without it.
 */
function stripPrefix(text: string, prefix: string): string {
  return text.startsWith(prefix) ? text.slice(prefix.length).trim() : text;
}

/**
 * Remove thousands commas from the whole part, checking they group digits in threes.
 * @param text - The number, with no sign.
 * @returns The number without commas, or null when the commas are not thousands separators.
 */
function removeThousands(text: string): string | null {
  if (!text.includes(',')) {
    return text;
  }
  const point = text.indexOf('.');
  const whole = point === -1 ? text : text.slice(0, point);
  const groups = whole.split(',');
  const [first = '', ...others] = groups;
  const isGrouped =
    first.length >= 1 &&
    first.length <= THOUSANDS_GROUP &&
    others.every((group) => group.length === THOUSANDS_GROUP);
  return isGrouped && !text.slice(whole.length).includes(',')
    ? groups.join('') + text.slice(whole.length)
    : null;
}
