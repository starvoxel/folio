// ------------------------------
// stage-import.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Import staging (AD-8, stages 4 to 7): checks the provider, matches pending transactions, marks
 * duplicates, locked-month rows and suspicious ones, calls the seams, and builds the `ImportDraft`.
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
import { missingPending, relistedPending, type MissingPending } from './missing-pending.js';
import type { ProviderProfile } from './provider-profile.js';
import {
  alreadyPosted,
  matchPending,
  possiblyIn,
  type HeldPending,
  type PendingMatch,
} from './pending-match.js';
import {
  isTransactionRow,
  STATEMENT_ROW_KIND,
  type StatementRow,
  type TransactionRow,
} from './read-statement.js';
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
  readonly pending: boolean;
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
  /** The account's pending transactions, which its rows may settle (I1.26). */
  readonly held: readonly HeldPending[];
  /** How many days apart a row and the pending transaction it settles may be. */
  readonly pendingMatchDays: number;
  /** Days after which a pending transaction the file no longer has is cleared; null for never. */
  readonly pendingClearDays: number | null;
  /** The day of the import, from the clock. */
  readonly importedOn: LocalDate;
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

/** What confirming does with a row. */
export const ROW_FATE = { add: 'add', replace: 'replace', skip: 'skip' } as const;

/** One of the values of `ROW_FATE`. */
export type RowFate = (typeof ROW_FATE)[keyof typeof ROW_FATE];

/** One row as the preview shows it. */
export interface DraftRow extends Omit<TransactionRow, 'kind'> {
  readonly month: YearMonth;
  readonly isPending: boolean;
  /** Matches a transaction already in the file (plan Approach 6). */
  readonly isDuplicate: boolean;
  /** Dated in a locked month, so listed and never added (I1.11). */
  readonly isInLockedMonth: boolean;
  /** Whether confirming uses the row, until the person changes it. */
  readonly isIncluded: boolean;
  /** The pending transaction it looks like a later version of, or null. */
  readonly pendingMatch: PendingMatch | null;
  /** Whether an included row takes that one's place instead of being added beside it. */
  readonly isReplacing: boolean;
  readonly suspicious: readonly SuspiciousCode[];
  readonly suggestedCategory: RuleMatch | null;
  readonly transferSuggestion: TransferSuggestion | null;
}

/** What the import does to one month. */
export interface MonthSummary {
  readonly month: YearMonth;
  readonly added: number;
  /** Rows that take the place of a pending transaction. */
  readonly replaced: number;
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
  /** Pending rows left out because their date or amount could not be read. */
  readonly pendingUnread: number;
  /** The day of the import. */
  readonly importedOn: LocalDate;
  /** Pending transactions the file still lists, whose last-listed date confirming moves on. */
  readonly relisted: readonly Id<'Transaction'>[];
  /** Pending transactions the file no longer has, which confirming clears (I1.28). */
  readonly missing: readonly MissingPending[];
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
  const transactions = input.rows.filter(isTransactionRow);
  const posted = existing.filter((row) => row.accountId === account.id && !row.pending);
  const months = [...new Set(transactions.map((row) => yearMonthOf(row.date)))].sort();
  const locked = new Set(lockedAmong(months, lockedMonths));
  const settled = settle(transactions, posted, input);
  const undecided = settled.rows.filter(
    (row) => !row.isDuplicate && row.pendingMatch?.isSure !== true,
  );
  const present = new Set([
    ...settled.listed,
    ...possiblyIn(undecided, input.held, input.pendingMatchDays),
  ]);
  const checked = settled.rows.map((row) => {
    const isInLockedMonth = locked.has(yearMonthOf(row.date));
    const isSure = row.pendingMatch?.isSure === true;
    const isMatchLocked = row.pendingMatch !== null && row.pendingMatch.lockedMonth !== null;
    return {
      ...row,
      isInLockedMonth,
      // A closed month already counts the pending transaction the row matches.
      isIncluded: !row.isDuplicate && !isInLockedMonth && !isMatchLocked,
      isReplacing: isSure && !isMatchLocked && !isInLockedMonth,
    };
  });
  // A row and the pending transaction it matches are likely one purchase, so the checks see one.
  const matched = new Set(checked.map((row) => row.pendingMatch?.transactionId));
  const unmatchedHeld = input.held.filter(({ id }) => !matched.has(id));
  const earlier = [...posted, ...unmatchedHeld];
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
    const { kind, ...fields } = row;
    return {
      ...fields,
      month: yearMonthOf(row.date),
      isPending: kind === STATEMENT_ROW_KIND.pending,
      suspicious: flags[index] ?? [],
      suggestedCategory: suggested[index] ?? null,
      transferSuggestion: null,
    };
  });
  const rows = withTransfers(unmatched, account.id, seams.transfers);
  const pendingUnread = input.rows.length - transactions.length;
  const postedRows = transactions.filter((row) => row.kind === STATEMENT_ROW_KIND.posted);
  return ok({
    accountId: account.id,
    providerId: profile.id,
    rows,
    pendingUnread,
    importedOn: input.importedOn,
    relisted: relistedPending(settled.listed, input.importedOn),
    missing: missingPending({
      absent: unmatchedHeld.filter((held) => !present.has(held)),
      dates: transactions.map((row) => row.date),
      postedDates: postedRows.map((row) => row.date),
      pendingUnread,
      coveredThrough: account.coveredThrough,
      importedOn: input.importedOn,
      clearDays: input.pendingClearDays,
    }),
    coverage: coverageOf(postedRows, account.coveredThrough),
    months: months.map((month) => summarise(month, rows)),
  });
}

/**
 * @param row - A row.
 * @param accountId - The account it is imported into.
 * @returns What a seam is told about it.
 */
function seamRowOf(
  row: Pick<TransactionRow, 'date' | 'description' | 'amount'>,
  accountId: Id<'Account'>,
): SeamRow {
  const { date, description, amount } = row;
  return { accountId, date, description, amount };
}

/** What a row is, besides the bank's own words. */
interface SettledRow extends TransactionRow {
  readonly isDuplicate: boolean;
  readonly pendingMatch: PendingMatch | null;
}

/**
 * Tell which rows are already in the budget and which are later versions of a pending transaction.
 * Each transaction accounts for one row, of its own kind first, so a second identical row can still
 * settle a pending one.
 * @param rows - The file's transactions.
 * @param posted - The account's posted transactions.
 * @param input - The account's pending transactions and the matching window.
 * @returns The rows, in order, and the pending transactions the file still lists unchanged.
 */
function settle(
  rows: readonly TransactionRow[],
  posted: readonly ExistingTransaction[],
  input: Pick<StagingInput, 'held' | 'pendingMatchDays'>,
): { readonly rows: readonly SettledRow[]; readonly listed: readonly HeldPending[] } {
  const postedKeys = listByKey(posted);
  const pendingKeys = listByKey(input.held);
  const isKnown = (row: TransactionRow): boolean =>
    postedKeys.has(duplicateKey(row)) ||
    (row.kind === STATEMENT_ROW_KIND.pending && pendingKeys.has(duplicateKey(row)));
  const takes = (row: TransactionRow, keys: ReadonlyMap<string, unknown[]>): boolean =>
    keys.get(duplicateKey(row))?.pop() !== undefined;
  const isPending = (row: TransactionRow): boolean => row.kind === STATEMENT_ROW_KIND.pending;
  const open = rows
    .filter((row) => !takes(row, isPending(row) ? pendingKeys : postedKeys))
    .filter((row) => !isPending(row) || !takes(row, postedKeys));
  const isLeft = new Set([...pendingKeys.values()].flat());
  const held = input.held.filter((row) => isLeft.has(row));
  const days = input.pendingMatchDays;
  const first = matchPending(open, held, days);
  const unsettled = open.filter(
    (row) => row.kind === STATEMENT_ROW_KIND.pending && first.get(row.line)?.isSure !== true,
  );
  const old = alreadyPosted(unsettled, [...postedKeys.values()].flat(), days);
  const matches =
    old.size === 0
      ? first
      : matchPending(
          open.filter((row) => !old.has(row.line)),
          held,
          days,
        );
  const settled = rows.map((row) => {
    const pendingMatch = matches.get(row.line) ?? null;
    const isDuplicate = pendingMatch === null && (isKnown(row) || old.has(row.line));
    return { ...row, pendingMatch, isDuplicate };
  });
  return { rows: settled, listed: input.held.filter((row) => !isLeft.has(row)) };
}

/**
 * @param rows - Transactions.
 * @returns Those that share each duplicate key.
 */
function listByKey<T extends Parameters<typeof duplicateKey>[0]>(
  rows: readonly T[],
): ReadonlyMap<string, T[]> {
  const lists = new Map<string, T[]>();
  for (const row of rows) {
    const key = duplicateKey(row);
    const list = lists.get(key) ?? [];
    list.push(row);
    lists.set(key, list);
  }
  return lists;
}

/**
 * Suggest transfers for the rows that will be added. A skipped row moves no money, and one that
 * replaces a pending transaction keeps what was decided about it, so neither is searched.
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
  const added = rows.filter((row) => rowFate(row) === ROW_FATE.add);
  const suggested = transfers.suggestTransfers(added.map((row) => seamRowOf(row, accountId)));
  const byLine = new Map(added.map((row, index) => [row.line, suggested[index] ?? null]));
  return rows.map((row) => ({ ...row, transferSuggestion: byLine.get(row.line) ?? null }));
}

/**
 * @param row - The row.
 * @param row.isIncluded - Whether confirming uses it.
 * @param row.isReplacing - Whether it then replaces a pending transaction.
 * @returns What confirming does with it.
 */
export function rowFate({
  isIncluded,
  isReplacing,
}: Pick<DraftRow, 'isIncluded' | 'isReplacing'>): RowFate {
  if (!isIncluded) {
    return ROW_FATE.skip;
  }
  return isReplacing ? ROW_FATE.replace : ROW_FATE.add;
}

/**
 * @param row - The row.
 * @returns True when it replaces a pending transaction that has a category of its own to keep.
 */
export function keepsCategory(row: DraftRow): boolean {
  return rowFate(row) === ROW_FATE.replace && row.pendingMatch?.isUncategorized === false;
}

/**
 * @param row - The row.
 * @returns True when it may replace the pending transaction it matches: no closed month stops it.
 */
export function canReplace(row: DraftRow): boolean {
  return (
    row.pendingMatch?.lockedMonth === null &&
    row.pendingMatch.pairLockedMonth === null &&
    !row.isInLockedMonth
  );
}

/**
 * Keep or skip one row of a draft (I1.8). A row in a locked month stays skipped (I1.11).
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
  return withRow(draft, { ...row, isIncluded }, transfers);
}

/**
 * Let a row take the place of the pending transaction it matches (I1.26), or be added beside it.
 * @param draft - The draft.
 * @param line - The row's line in the file.
 * @param isReplacing - True to replace.
 * @param transfers - Transfer matching's part in staging.
 * @returns The new draft; the same one when nothing changes.
 */
export function replaceWithRow(
  draft: ImportDraft,
  line: number,
  isReplacing: boolean,
  transfers: TransfersSeam,
): ImportDraft {
  const row = draft.rows.find((candidate) => candidate.line === line);
  return row === undefined || !canReplace(row) || row.isReplacing === isReplacing
    ? draft
    : withRow(draft, { ...row, isReplacing }, transfers);
}

/**
 * Clear a pending transaction the file no longer has (I1.28), or keep it.
 * @param draft - The draft.
 * @param id - The pending transaction.
 * @param isCleared - True to remove it when the import is confirmed.
 * @returns The new draft.
 */
export function clearMissing(
  draft: ImportDraft,
  id: Id<'Transaction'>,
  isCleared: boolean,
): ImportDraft {
  const missing = draft.missing.map((held) => (held.id === id ? { ...held, isCleared } : held));
  return { ...draft, missing };
}

/**
 * Put a changed row in a draft, count its month again and search for transfers again, since the row
 * can be the better match of another one's other side.
 * @param draft - The draft.
 * @param row - The row as now chosen.
 * @param transfers - Transfer matching's part in staging.
 * @returns The new draft.
 */
function withRow(draft: ImportDraft, row: DraftRow, transfers: TransfersSeam): ImportDraft {
  const chosen = draft.rows.map((other) => (other.line === row.line ? row : other));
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
function coverageOf(rows: readonly TransactionRow[], coveredThrough: LocalDate | null): Coverage {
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
  const added = inMonth.filter((row) => rowFate(row) === ROW_FATE.add);
  const sum = (amounts: readonly Money[]): Money => amounts.reduce(addMoney, ZERO_MONEY);
  return {
    month,
    added: added.length,
    replaced: inMonth.filter((row) => rowFate(row) === ROW_FATE.replace).length,
    moneyIn: sum(added.filter((row) => row.amount > 0).map((row) => row.amount)),
    moneyOut: sum(added.filter((row) => row.amount < 0).map((row) => row.amount)),
    duplicates: inMonth.filter((row) => row.isDuplicate).length,
    lockedSkipped: inMonth.filter((row) => row.isInLockedMonth).length,
  };
}
