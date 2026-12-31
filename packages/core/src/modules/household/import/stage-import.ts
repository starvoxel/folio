// ------------------------------
// stage-import.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Import staging (AD-8, stages 4 to 7): drops pending rows, checks the provider, marks duplicates,
 * locked-month rows and suspicious ones, calls the seams, and builds the `ImportDraft`.
 */

import type { Id } from '../../../domain/id.js';
import {
  dayNumber,
  yearMonthOf,
  type LocalDate,
  type YearMonth,
} from '../../../domain/local-date.js';
import { ZERO_MONEY, addMoney, type Money } from '../../../domain/money.js';
import { lockedAmong } from '../../../commands/lock-guard.js';
import { err, ok, type Result } from '../../../support/result.js';
import type { RuleMatch } from '../transaction.js';
import { STAGING_FAILURE, type StagingFailure } from './import-failures.js';
import type { ImportSeams, SeamRow, TransfersSeam, TransferSuggestion } from './import-seams.js';
import { merchantKey } from './merchant-key.js';
import type { ProviderProfile } from './provider-profile.js';
import { STATEMENT_ROW_KIND, type PostedRow, type StatementRow } from './read-statement.js';
import {
  flagSuspicious,
  type SuspiciousCode,
  type SuspiciousThresholds,
} from './suspicious-checks.js';

/** A transaction already in the budget file, as staging needs it. */
export interface ExistingTransaction {
  readonly accountId: Id<'Account'>;
  readonly date: LocalDate;
  readonly amount: Money;
  readonly description: string;
}

/** The account chosen for the import. */
export interface StagingAccount {
  readonly id: Id<'Account'>;
  /** The id of the profile the account's provider uses, or null when it has none. */
  readonly provider: string | null;
  /** The latest date of the account's imported data (I1.12), or null before its first import. */
  readonly coveredThrough: LocalDate | null;
}

/** Everything staging reads. */
export interface StagingInput {
  readonly account: StagingAccount;
  readonly profile: ProviderProfile;
  readonly rows: readonly StatementRow[];
  readonly existing: readonly ExistingTransaction[];
  readonly lockedMonths: readonly YearMonth[];
  readonly thresholds: SuspiciousThresholds;
  readonly seams: ImportSeams;
}

/** How the file's dates meet the account's covered-through date (I1.13). */
export const COVERAGE_KIND = {
  firstImport: 'firstImport',
  continuous: 'continuous',
  gap: 'gap',
} as const;

/** The coverage of a file; a gap names the dates either side of the missing days. */
export type Coverage =
  | { readonly kind: typeof COVERAGE_KIND.firstImport | typeof COVERAGE_KIND.continuous }
  | {
      readonly kind: typeof COVERAGE_KIND.gap;
      readonly coveredThrough: LocalDate;
      readonly firstDate: LocalDate;
    };

/** One posted row as the preview shows it. */
export interface DraftRow extends Omit<PostedRow, 'kind'> {
  readonly month: YearMonth;
  /** Matches a transaction already in the file (plan Approach 6). */
  readonly isDuplicate: boolean;
  /** Dated in a locked month, so listed and never added (I1.11). */
  readonly isInLockedMonth: boolean;
  /** Whether confirming adds the row: not a duplicate and not locked, until the person changes it. */
  readonly isIncluded: boolean;
  readonly suspicious: readonly SuspiciousCode[];
  readonly suggestedCategory: RuleMatch | null;
  readonly transferSuggestion: TransferSuggestion | null;
}

/** What the import does to one month. */
export interface MonthSummary {
  readonly month: YearMonth;
  readonly added: number;
  readonly moneyIn: Money;
  readonly moneyOut: Money;
  readonly duplicates: number;
  readonly lockedSkipped: number;
}

/** Everything the preview shows and confirming applies (AD-8, stage 7). */
export interface ImportDraft {
  readonly accountId: Id<'Account'>;
  readonly providerId: string;
  readonly rows: readonly DraftRow[];
  readonly pendingDropped: number;
  readonly coverage: Coverage;
  /** One entry per month the file touches, earliest first. */
  readonly months: readonly MonthSummary[];
}

/**
 * Stage a read statement against the budget. Pure: the same input always gives the same draft.
 * @param input - The account, profile, rows and what the budget already holds.
 * @returns The draft, or why the file is refused.
 */
export function stageImport(input: StagingInput): Result<ImportDraft, StagingFailure> {
  const { account, profile, existing, lockedMonths, thresholds, seams } = input;
  if (account.provider !== profile.id) {
    return err(STAGING_FAILURE.providerMismatch);
  }
  const posted = input.rows.filter(
    (row): row is PostedRow => row.kind === STATEMENT_ROW_KIND.posted,
  );
  const earlier = existing.filter((row) => row.accountId === account.id);
  const known = new Set(earlier.map(duplicateKey));
  const months = [...new Set(posted.map((row) => yearMonthOf(row.date)))].sort();
  const locked = new Set(lockedAmong(months, lockedMonths));
  const checked = posted.map((row) => ({ ...row, isDuplicate: known.has(duplicateKey(row)) }));
  const flags = flagSuspicious(
    checked,
    earlier.map((row) => ({ ...row, currency: null })),
    thresholds,
  );
  const suggested = seams.rules.suggestCategories(
    checked.map((row) => ({
      ...seamRowOf(row, account.id),
      profileId: profile.id,
      merchantCategory: row.merchantCategory,
    })),
  );
  const unmatched = checked.map((row, index): DraftRow => {
    const { line, raw, date, description, amount, balance, currency } = row;
    const { merchantCategory, isDuplicate } = row;
    const isInLockedMonth = locked.has(yearMonthOf(row.date));
    return {
      line,
      raw,
      date,
      description,
      amount,
      balance,
      currency,
      merchantCategory,
      month: yearMonthOf(date),
      isDuplicate,
      isInLockedMonth,
      isIncluded: !isDuplicate && !isInLockedMonth,
      suspicious: flags[index] ?? [],
      suggestedCategory: suggested[index] ?? null,
      transferSuggestion: null,
    };
  });
  const rows = withTransfers(unmatched, account.id, seams.transfers);
  return ok({
    accountId: account.id,
    providerId: profile.id,
    rows,
    pendingDropped: input.rows.length - posted.length,
    coverage: coverageOf(posted, account.coveredThrough),
    months: months.map((month) => summarise(month, rows)),
  });
}

/**
 * @param row - A posted row.
 * @param accountId - The account it is imported into.
 * @returns What a seam is told about it.
 */
function seamRowOf(
  row: Pick<PostedRow, 'date' | 'description' | 'amount'>,
  accountId: Id<'Account'>,
): SeamRow {
  const { date, description, amount } = row;
  return { accountId, date, description, amount };
}

/**
 * Suggest transfers for the rows that will be added. A skipped row moves no money, so it is never
 * one side of a transfer.
 * @param rows - The draft's rows.
 * @param accountId - The account they are imported into.
 * @param transfers - Transfer matching's part in staging.
 * @returns The rows with the suggestions of this selection.
 */
function withTransfers(
  rows: readonly DraftRow[],
  accountId: Id<'Account'>,
  transfers: TransfersSeam,
): readonly DraftRow[] {
  const added = rows.filter((row) => row.isIncluded);
  const suggested = transfers.suggestTransfers(added.map((row) => seamRowOf(row, accountId)));
  const byLine = new Map(added.map((row, index) => [row.line, suggested[index] ?? null]));
  return rows.map((row) => ({ ...row, transferSuggestion: byLine.get(row.line) ?? null }));
}

/**
 * Keep or skip one row of a draft (I1.8), count its month again and search for transfers again,
 * since the row can be the better match of another one's other side. A row in a locked month stays
 * skipped (I1.11).
 * @param draft - The draft.
 * @param line - The row's line in the file.
 * @param isIncluded - True to add the row when the import is confirmed.
 * @param transfers - Transfer matching's part in staging.
 * @returns The new draft; the same one when nothing changes.
 */
export function includeRow(
  draft: ImportDraft,
  line: number,
  isIncluded: boolean,
  transfers: TransfersSeam,
): ImportDraft {
  const row = draft.rows.find((candidate) => candidate.line === line);
  if (row === undefined || row.isInLockedMonth || row.isIncluded === isIncluded) {
    return draft;
  }
  const chosen = draft.rows.map((other) => (other === row ? { ...row, isIncluded } : other));
  const rows = withTransfers(chosen, draft.accountId, transfers);
  return {
    ...draft,
    rows,
    months: draft.months.map((summary) =>
      summary.month === row.month ? summarise(row.month, rows) : summary,
    ),
  };
}

/**
 * The key two rows share when one duplicates the other: date, amount and merchant.
 * @param row - A row of the account.
 * @returns The key.
 */
function duplicateKey(row: Pick<ExistingTransaction, 'date' | 'amount' | 'description'>): string {
  return `${row.date}|${String(row.amount)}|${merchantKey(row.description)}`;
}

/**
 * Compare a file's first date with the account's covered-through date.
 * @param rows - The posted rows.
 * @param coveredThrough - The account's covered-through date, or null.
 * @returns A gap when the file starts more than a day after it.
 */
function coverageOf(rows: readonly PostedRow[], coveredThrough: LocalDate | null): Coverage {
  const firstDate = rows.map((row) => row.date).sort()[0];
  if (coveredThrough === null) {
    return { kind: COVERAGE_KIND.firstImport };
  }
  if (firstDate === undefined || dayNumber(firstDate) - dayNumber(coveredThrough) <= 1) {
    return { kind: COVERAGE_KIND.continuous };
  }
  return { kind: COVERAGE_KIND.gap, coveredThrough, firstDate };
}

/**
 * Summarise one month of the draft.
 * @param month - The month.
 * @param rows - Every draft row.
 * @returns What confirming as drafted would add to it.
 */
function summarise(month: YearMonth, rows: readonly DraftRow[]): MonthSummary {
  const inMonth = rows.filter((row) => row.month === month);
  const added = inMonth.filter((row) => row.isIncluded);
  const sum = (amounts: readonly Money[]): Money => amounts.reduce(addMoney, ZERO_MONEY);
  return {
    month,
    added: added.length,
    moneyIn: sum(added.filter((row) => row.amount > 0).map((row) => row.amount)),
    moneyOut: sum(added.filter((row) => row.amount < 0).map((row) => row.amount)),
    duplicates: inMonth.filter((row) => row.isDuplicate).length,
    lockedSkipped: inMonth.filter((row) => row.isInLockedMonth).length,
  };
}
