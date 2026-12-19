// ------------------------------
// money-label.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Formats an amount for people, from its integer cents. */

import { moneyToDecimalString, type Money } from '@folio/core';

const THOUSANDS = /\B(?=(\d{3})+$)/gu;

/**
 * Write an amount for people, such as "$1,250.50" or "-$12.00", from the integer cents and never
 * through a float. Folio has one currency (more are not planned), so the symbol is fixed.
 * @param value - The amount.
 * @returns The amount with a dollar sign and thousands separators.
 */
export function formatMoney(value: Money): string {
  const decimal = moneyToDecimalString(value);
  const negative = decimal.startsWith('-');
  const [whole = '', fraction = ''] = (negative ? decimal.slice(1) : decimal).split('.');
  return `${negative ? '-' : ''}$${whole.replace(THOUSANDS, ',')}.${fraction}`;
}
