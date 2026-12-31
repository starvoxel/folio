// ------------------------------
// transaction.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The household transaction record (AD-6): the bank's row, its lines and its source fingerprint. */

import type { Id } from '../../domain/id.js';
import type { LocalDate } from '../../domain/local-date.js';
import { sumMoney, type Money } from '../../domain/money.js';
import type { SuspiciousCode } from './import/suspicious-checks.js';

/** How a line's category was set (AD-6). */
export const CATEGORY_SET_BY = { none: 'none', manual: 'manual', rule: 'rule' } as const;

/** One of the values of `CATEGORY_SET_BY`. */
export type CategorySetBy = (typeof CATEGORY_SET_BY)[keyof typeof CATEGORY_SET_BY];

/** A share of a transaction with its category; a transaction's lines sum to its amount. */
export interface TransactionLine {
  readonly amount: Money;
  /** Null exactly when `setBy` is `none`. */
  readonly categoryId: Id<'Category'> | null;
  readonly setBy: CategorySetBy;
  /**
   * The rule that set the category (C1.10), not null exactly when `setBy` is `rule`. A deleted rule
   * leaves its categories, so the id may name no rule.
   */
  readonly ruleId: Id<'Rule'> | null;
}

/**
 * @param amount - The line's share.
 * @param categoryId - A category the person chose, or null for none.
 * @returns The line.
 */
export function lineByHand(amount: Money, categoryId: Id<'Category'> | null): TransactionLine {
  const setBy = categoryId === null ? CATEGORY_SET_BY.none : CATEGORY_SET_BY.manual;
  return { amount, categoryId, setBy, ruleId: null };
}

/**
 * @param amount - The line's share.
 * @param match - The rule that won and its category, or null when none fits.
 * @returns The line.
 */
export function lineByRule(amount: Money, match: RuleMatch | null): TransactionLine {
  return match === null
    ? { amount, categoryId: null, setBy: CATEGORY_SET_BY.none, ruleId: null }
    : { amount, ...match, setBy: CATEGORY_SET_BY.rule };
}

/** The rule that won for a line, and its category. */
export interface RuleMatch {
  readonly ruleId: Id<'Rule'>;
  readonly categoryId: Id<'Category'>;
}

/**
 * Where an imported row came from (AD-8). The raw text can hold a merchant and an amount, so it
 * lives only in the file's transactions part, never in a log, an error or an audit entry.
 */
export interface SourceFingerprint {
  /** SHA-256 of the imported file's bytes, lower-case hexadecimal. */
  readonly fileHash: string;
  /** The row's line number in that file. */
  readonly line: number;
  readonly raw: string;
}

/** The suspicious checks a row tripped at import (I1.20), and whether the person dismissed them. */
export interface SuspiciousFlag {
  readonly codes: readonly SuspiciousCode[];
  readonly dismissed: boolean;
}

/** A transaction the person confirmed as fraud (I1.22); the classifier excludes it from totals. */
export interface FraudMark {
  readonly note: string;
}

/** A transaction (AD-6). Money in is positive. */
export interface Transaction {
  readonly id: Id<'Transaction'>;
  readonly accountId: Id<'Account'>;
  readonly date: LocalDate;
  readonly description: string;
  /** The bank's own category for the merchant, as its file wrote it, for rules (C1.4); or null. */
  readonly merchantCategory: string | null;
  readonly amount: Money;
  readonly source: SourceFingerprint;
  /** True while the bank has not posted it, so it can still change or never happen (I1.9). */
  readonly pending: boolean;
  /** The day of the import that last listed it as pending (I1.28); null once posted. */
  readonly pendingSeenOn: LocalDate | null;
  /** At least one; an unsplit transaction has one. */
  readonly lines: readonly TransactionLine[];
  readonly suspicious: SuspiciousFlag | null;
  readonly fraud: FraudMark | null;
  /** What the person wrote about it (C1.16), or null. In the file only, never in a log. */
  readonly note: string | null;
}

/**
 * @param transaction - A transaction.
 * @param transaction.lines - Its lines.
 * @returns True when neither a rule nor the person has categorized or split it.
 */
export function isUncategorized({ lines }: Pick<Transaction, 'lines'>): boolean {
  return lines.length === 1 && lines[0]?.setBy === CATEGORY_SET_BY.none;
}

/** Names one line of a transaction, since a line has no id of its own. */
export interface LineRef {
  readonly transactionId: Id<'Transaction'>;
  /** The line's position in its transaction. */
  readonly line: number;
}

/**
 * @param ref - A line.
 * @returns A key that two references to the same line share.
 */
export function lineKey(ref: LineRef): string {
  return `${ref.transactionId}#${String(ref.line)}`;
}

/**
 * @param transactions - Every transaction.
 * @param accountId - An account.
 * @returns True when any transaction belongs to the account.
 */
export function hasTransactions(
  transactions: readonly Transaction[],
  accountId: Id<'Account'>,
): boolean {
  return transactions.some((transaction) => transaction.accountId === accountId);
}

/**
 * Add up lines. Every partial sum is checked, so the command that splits and the schema that reads
 * the file always agree.
 * @param lines - The lines, each a valid amount.
 * @returns Their total, or null when it is not a safe amount.
 */
export function sumOfLines(lines: readonly Pick<TransactionLine, 'amount'>[]): Money | null {
  try {
    return sumMoney(lines.map((line) => line.amount));
  } catch {
    return null;
  }
}
