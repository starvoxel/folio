// ------------------------------
// stage-import.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import ctfsCsv from '#tests/fixtures/csv/providers/ctfs.csv?raw';
import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import { SIGNED_CSV, SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { CATEGORIZED_BUDGET, CATEGORY } from '#tests/support/categorized-budget.js';
import {
  describedAs,
  inventedCategoryId,
  inventedRule,
  inventedRuleId,
} from '#tests/support/invented-rules.js';
import { id } from '../../../domain/id.js';
import { localDate, yearMonth } from '../../../domain/local-date.js';
import { money } from '../../../domain/money.js';
import { unwrapResult } from '../../../support/result.js';
import { DEFAULT_PENDING_CLEAR_DAYS, DEFAULT_PENDING_DAYS } from '../household-preferences.js';
import { runRules } from '../rules/rule-impact.js';
import { CONDITION_KIND } from '../rules/rule.js';
import { BUNDLED_PROFILES } from './bundled-profiles.js';
import { readCsv } from './csv-reader.js';
import { STAGING_FAILURE } from './import-failures.js';
import { NULL_SEAMS, type ImportSeams, type TransferSuggestion } from './import-seams.js';
import type { HeldPending } from './pending-match.js';
import {
  STATEMENT_ROW_KIND,
  readStatement,
  type TransactionRow,
  type StatementRow,
} from './read-statement.js';
import {
  COVERAGE_KIND,
  clearMissing,
  includeRow,
  stageImport,
  replaceWithRow,
  ROW_FATE,
  rowFate,
  type ExistingTransaction,
  type ImportDraft,
  type StagingInput,
} from './stage-import.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS } from './suspicious-checks.js';

const ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-000000000001');
const OTHER_ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-000000000002');
const MATCH = { ruleId: inventedRuleId(1), categoryId: inventedCategoryId(1) };
const NOVEMBER = yearMonth('2026-11');
const EQ_PROFILE = BUNDLED_PROFILES.find((profile) => profile.id === 'eq-bank') ?? SIGNED_PROFILE;
const eqRows = unwrapResult(readStatement(unwrapResult(readCsv(eqBankCsv)), EQ_PROFILE));
const signedRows = unwrapResult(readStatement(unwrapResult(readCsv(SIGNED_CSV)), SIGNED_PROFILE));

/**
 * Build a staging input for the EQ Bank fixture, with overrides.
 * @param overrides - The fields to change.
 * @returns The input.
 */
function input(overrides: Partial<StagingInput> = {}): StagingInput {
  return {
    account: { id: ACCOUNT_ID, provider: EQ_PROFILE.id, coveredThrough: null },
    profile: EQ_PROFILE,
    rows: eqRows,
    existing: [],
    held: [],
    pendingMatchDays: DEFAULT_PENDING_DAYS,
    pendingClearDays: DEFAULT_PENDING_CLEAR_DAYS,
    importedOn: localDate('2026-12-31'),
    lockedMonths: [],
    thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
    seams: NULL_SEAMS,
    ...overrides,
  };
}

/**
 * Turn read rows into transactions already in the file.
 * @param rows - The rows.
 * @param accountId - The account they belong to.
 * @returns The transactions.
 */
function asExisting(
  rows: readonly StatementRow[],
  accountId = ACCOUNT_ID,
): readonly ExistingTransaction[] {
  return rows
    .filter((row): row is TransactionRow => row.kind === STATEMENT_ROW_KIND.posted)
    .map(({ date, amount, description }) => ({
      accountId,
      date,
      amount,
      description,
      pending: false,
    }));
}

/**
 * Build a posted row.
 * @param date - The date, `YYYY-MM-DD`.
 * @param description - The merchant.
 * @param cents - The amount; negative is a charge.
 * @returns The row.
 */
function posted(date: string, description: string, cents: number): TransactionRow {
  return {
    kind: STATEMENT_ROW_KIND.posted,
    line: 2,
    raw: '',
    date: localDate(date),
    description,
    amount: money(cents),
    balance: null,
    currency: null,
    merchantCategory: null,
  };
}

const TRANSFER: TransferSuggestion = {
  counterpart: {
    transactionId: id<'Transaction'>('00000000-0000-4000-8000-0000000000ff'),
    line: 0,
  },
  date: localDate('2026-12-20'),
  lockedMonth: null,
};

describe('stageImport', () => {
  describe('aFileWithTheBanksCategories', () => {
    it('keepsThemAndLetsRulesMatchThem', () => {
      const profile = BUNDLED_PROFILES.find(({ id }) => id === 'ctfs') ?? SIGNED_PROFILE;
      const rows = unwrapResult(readStatement(unwrapResult(readCsv(ctfsCsv)), profile));
      const isFuel = { kind: CONDITION_KIND.merchantCategory, category: 'fuel' };
      const rule = inventedRule(1, [isFuel], { categoryId: CATEGORY.travel });
      const rules: ImportSeams['rules'] = {
        suggestCategories: (each) =>
          runRules({ ...CATEGORIZED_BUDGET, rules: [rule] }, each).matches,
      };
      const account = { id: ACCOUNT_ID, provider: profile.id, coveredThrough: null };
      const seams = { ...NULL_SEAMS, rules };
      const draft = unwrapResult(stageImport(input({ account, profile, rows, seams })));
      expect(
        draft.rows
          .slice(0, 3)
          .map((row) => [row.merchantCategory, row.suggestedCategory?.categoryId]),
      ).toEqual([
        ['Fuel', CATEGORY.travel],
        ['Home stores', undefined],
        ['Grocery', undefined],
      ]);
    });
  });

  describe('twoMonthFile', () => {
    it('filesEachRowUnderItsOwnMonth', () => {
      const draft = unwrapResult(stageImport(input()));
      expect(draft.months.map(({ month, added }) => [month, added])).toEqual([
        ['2026-11', 7],
        ['2026-12', 7],
      ]);
    });

    it('includesEveryRow', () => {
      const draft = unwrapResult(stageImport(input()));
      expect(draft.rows.filter((row) => row.isIncluded)).toHaveLength(eqRows.length);
    });
  });

  describe('accountWithAnotherProvider', () => {
    it('returnsProviderMismatch', () => {
      const account = { id: ACCOUNT_ID, provider: 'rbc', coveredThrough: null };
      expect(stageImport(input({ account }))).toEqual({
        ok: false,
        error: STAGING_FAILURE.providerMismatch,
      });
    });
  });

  describe('accountWithNoProvider', () => {
    it('returnsProviderMismatch', () => {
      const account = { id: ACCOUNT_ID, provider: null, coveredThrough: null };
      expect(stageImport(input({ account }))).toEqual({
        ok: false,
        error: STAGING_FAILURE.providerMismatch,
      });
    });
  });

  describe('identicalFileImportedAgain', () => {
    it('flagsEveryRowAsADuplicateAndAddsNone', () => {
      const draft = unwrapResult(stageImport(input({ existing: asExisting(eqRows) })));
      expect(draft.rows.filter((row) => row.isDuplicate && !row.isIncluded)).toHaveLength(
        eqRows.length,
      );
    });
  });

  describe('sameRowsInAnotherAccount', () => {
    it('flagsNoDuplicates', () => {
      const existing = asExisting(eqRows, OTHER_ACCOUNT_ID);
      const draft = unwrapResult(stageImport(input({ existing })));
      expect(draft.rows.filter((row) => row.isDuplicate)).toEqual([]);
    });
  });

  describe('exportOverlappingAnEarlierImport', () => {
    it('countsTheOverlapOnceForRepeatedCharges', () => {
      const existing = asExisting([posted('2026-11-28', 'Cafe', -450)]);
      const rows = [posted('2026-11-28', 'Cafe', -450), posted('2026-11-30', 'Cafe', -450)];
      const draft = unwrapResult(stageImport(input({ existing, rows })));
      expect(draft.rows.map((row) => row.suspicious)).toEqual([[], []]);
    });
  });

  describe('twoIdenticalRowsInOneFile', () => {
    it('keepsBoth', () => {
      const [first] = eqRows;
      const rows = first === undefined ? [] : [first, first];
      const draft = unwrapResult(stageImport(input({ rows })));
      expect(draft.rows.map((row) => row.isIncluded)).toEqual([true, true]);
    });
  });

  describe('fileStartingAfterCoveredThrough', () => {
    it('warnsOfAGap', () => {
      const account = {
        id: ACCOUNT_ID,
        provider: EQ_PROFILE.id,
        coveredThrough: localDate('2026-10-31'),
      };
      expect(unwrapResult(stageImport(input({ account }))).coverage).toEqual({
        kind: COVERAGE_KIND.gap,
        coveredThrough: localDate('2026-10-31'),
        firstDate: localDate('2026-11-03'),
      });
    });
  });

  describe('fileStartingTheDayAfterCoveredThrough', () => {
    it('isContinuous', () => {
      const account = {
        id: ACCOUNT_ID,
        provider: EQ_PROFILE.id,
        coveredThrough: localDate('2026-11-02'),
      };
      expect(unwrapResult(stageImport(input({ account }))).coverage).toEqual({
        kind: COVERAGE_KIND.continuous,
      });
    });
  });

  describe('firstImport', () => {
    it('reportsFirstImport', () => {
      expect(unwrapResult(stageImport(input())).coverage).toEqual({
        kind: COVERAGE_KIND.firstImport,
      });
    });
  });

  describe('lockedMonth', () => {
    it('listsAndSkipsItsRowsWhileTheRestImport', () => {
      const draft = unwrapResult(stageImport(input({ lockedMonths: [yearMonth('2026-11')] })));
      expect(
        draft.months.map(({ month, added, lockedSkipped }) => [month, added, lockedSkipped]),
      ).toEqual([
        ['2026-11', 0, 7],
        ['2026-12', 7, 0],
      ]);
    });
  });

  describe('pendingRows', () => {
    it('areIncludedAndMarked', () => {
      const profile = SIGNED_PROFILE;
      const account = { id: ACCOUNT_ID, provider: profile.id, coveredThrough: null };
      const draft = unwrapResult(stageImport(input({ account, profile, rows: signedRows })));
      expect(draft.rows.map((row) => [row.isPending, row.isIncluded])).toEqual([
        [false, true],
        [false, true],
        [true, true],
      ]);
    });
  });

  describe('monthSummary', () => {
    it('totalsMoneyInAndOutOfTheAddedRows', () => {
      const [first, second] = eqRows;
      const rows = first === undefined || second === undefined ? [] : [first, second];
      const draft = unwrapResult(stageImport(input({ rows })));
      expect(draft.months).toEqual([
        {
          month: yearMonth('2026-12'),
          added: 2,
          replaced: 0,
          moneyIn: money(29_140),
          moneyOut: money(-5_914),
          duplicates: 0,
          lockedSkipped: 0,
        },
      ]);
    });
  });

  describe('seams', () => {
    it('carriesTheirSuggestions', () => {
      const seams: ImportSeams = {
        rules: { suggestCategories: (rows) => rows.map(() => MATCH) },
        transfers: { suggestTransfers: (rows) => rows.map(() => TRANSFER) },
      };
      const [row] = unwrapResult(stageImport(input({ seams }))).rows;
      expect([row?.suggestedCategory, row?.transferSuggestion]).toEqual([MATCH, TRANSFER]);
    });
  });

  describe('rowsThatAreSkipped', () => {
    it('areNotOfferedAsTransfers', () => {
      const seams: ImportSeams = {
        ...NULL_SEAMS,
        transfers: { suggestTransfers: (rows) => rows.map(() => TRANSFER) },
      };
      const draft = unwrapResult(
        stageImport(input({ seams, lockedMonths: [yearMonth('2026-11')] })),
      );
      for (const row of draft.rows) {
        expect(row.transferSuggestion).toEqual(row.isIncluded ? TRANSFER : null);
      }
      expect(draft.rows.some((row) => !row.isIncluded)).toBe(true);
    });
  });

  describe('emptyInput', () => {
    it('returnsAnEmptyDraft', () => {
      expect(unwrapResult(stageImport(input({ rows: [] })))).toEqual({
        accountId: ACCOUNT_ID,
        providerId: EQ_PROFILE.id,
        rows: [],
        pendingUnread: 0,
        importedOn: '2026-12-31',
        relisted: [],
        missing: [],
        coverage: { kind: COVERAGE_KIND.firstImport },
        months: [],
      });
    });
  });
});

describe('includeRow', () => {
  describe('aDuplicateThePersonKeeps', () => {
    const draft = unwrapResult(stageImport(input({ existing: asExisting(eqRows) })));
    const first = draft.rows[0];
    const kept = includeRow(draft, first?.line ?? 0, true, NULL_SEAMS.transfers);

    it('isAdded', () => {
      expect(kept.rows.filter((row) => row.isIncluded).map((row) => row.line)).toEqual([
        first?.line,
      ]);
    });

    it('countsInItsMonthOnly', () => {
      expect(kept.months.map(({ month, added }) => [month, added])).toEqual(
        draft.months.map(({ month }) => [month, month === first?.month ? 1 : 0]),
      );
    });

    it('returnsToTheFirstDraftWhenSkippedAgain', () => {
      expect(includeRow(kept, first?.line ?? 0, false, NULL_SEAMS.transfers)).toEqual(draft);
    });
  });

  describe('aRowInALockedMonth', () => {
    it('staysSkipped', () => {
      const draft = unwrapResult(stageImport(input({ lockedMonths: [NOVEMBER] })));
      const locked = draft.rows.find((row) => row.isInLockedMonth);
      expect(locked).toBeDefined();
      expect(includeRow(draft, locked?.line ?? 0, true, NULL_SEAMS.transfers)).toBe(draft);
    });
  });
});

const HELD: HeldPending = {
  id: id<'Transaction'>('00000000-0000-4000-8000-0000000000a1'),
  date: localDate('2026-12-03'),
  description: 'Corner Cafe',
  amount: money(-450),
  isSplit: false,
  isUncategorized: false,
  seenOn: localDate('2026-12-31'),
  lockedMonth: null,
  pairLockedMonth: null,
  decisionLockedMonth: null,
};

/**
 * Stage rows for an account that has pending transactions.
 * @param held - The pending transactions.
 * @param rows - The file's rows.
 * @param overrides - Other staging fields.
 * @returns The draft.
 */
function settle(
  held: readonly HeldPending[],
  rows: readonly StatementRow[],
  overrides: Partial<StagingInput> = {},
): ImportDraft {
  const lines = rows.map((row, index) => ({ ...row, line: index + 2 }));
  return unwrapResult(stageImport(input({ held, rows: lines, ...overrides })));
}

const later = posted('2026-12-05', 'Corner Cafe', -450);
const tipped = posted('2026-12-03', 'Corner Cafe', -550);

/**
 * @param row - A row.
 * @returns It as the file of a bank that has not posted it yet.
 */
function pending(row: TransactionRow): TransactionRow {
  return { ...row, kind: STATEMENT_ROW_KIND.pending };
}

describe('pendingTransactionsTheFileNoLongerHas', () => {
  const old = { ...HELD, seenOn: localDate('2026-12-04') };
  const twin = { ...old, id: id<'Transaction'>('00000000-0000-4000-8000-0000000000a2') };
  const newer = posted('2026-12-08', 'Invented Employer', 100_000);
  const earlier = posted('2026-12-01', 'Invented Grocer', -2_000);

  describe('oneInNoRow', () => {
    it('isClearedUntilThePersonKeepsIt', () => {
      const draft = settle([old], [earlier, newer]);
      expect(draft.missing.map((held) => [held.id, held.isCleared])).toEqual([[old.id, true]]);
      const [kept] = clearMissing(draft, old.id, false).missing;
      expect(kept?.isCleared).toBe(false);
    });
  });

  describe('oneOfTwoIdenticalOnesStillListed', () => {
    it('clearsOnlyTheOther', () => {
      const same = pending(posted('2026-12-03', 'Corner Cafe', -450));
      const draft = settle([old, twin], [earlier, same, newer]);
      expect([...draft.relisted, ...draft.missing.map((held) => held.id)].toSorted()).toEqual([
        old.id,
        twin.id,
      ]);
      expect([draft.relisted.length, draft.missing.length]).toEqual([1, 1]);
    });
  });

  describe('severalThatOneRowMayBeALaterVersionOf', () => {
    it('allStay', () => {
      const smaller = { ...twin, amount: money(-200) };
      expect(settle([old, smaller], [earlier, tipped, newer]).missing).toEqual([]);
      const before = { ...old, date: localDate('2026-12-04') };
      const after = { ...twin, date: localDate('2026-12-06') };
      expect(settle([before, after], [earlier, later, newer]).missing).toEqual([]);
    });
  });

  describe('theOtherOfTwoWhenOneSurelyPosted', () => {
    it('isCleared', () => {
      const other = { ...twin, amount: money(-900) };
      const draft = settle([old, other], [earlier, later, newer]);
      expect(draft.missing.map((held) => held.id)).toEqual([other.id]);
    });
  });

  describe('oneBesideAnIdenticalPostedPurchase', () => {
    it.each([
      ['pendingFirst', true],
      ['postedFirst', false],
    ])('isStillListedInEitherOrder', (_name, isPendingFirst) => {
      const row = posted('2026-12-03', 'Corner Cafe', -450);
      const rows = isPendingFirst ? [pending(row), row] : [row, pending(row)];
      const draft = settle([old], [earlier, ...rows, newer], { existing: asExisting([row]) });
      expect(draft.relisted).toEqual([old.id]);
      expect(draft.rows.slice(1, 3).map(rowFate)).toEqual([ROW_FATE.skip, ROW_FATE.skip]);
    });
  });

  describe('oneThatARowMayBeALaterVersionOf', () => {
    it('staysWhateverThePersonDecides', () => {
      const draft = settle([old], [earlier, tipped, newer]);
      expect(draft.missing).toEqual([]);
      expect(includeRow(draft, 3, false, NULL_SEAMS.transfers).missing).toEqual([]);
    });
  });
});

describe('rulesAndPendingRows', () => {
  describe('aPendingRow', () => {
    it('isGivenACategoryLikeAPostedOne', () => {
      const rule = inventedRule(1, [describedAs('cafe')], { categoryId: CATEGORY.travel });
      const rules: ImportSeams['rules'] = {
        suggestCategories: (rows) =>
          runRules({ ...CATEGORIZED_BUDGET, rules: [rule] }, rows).matches,
      };
      const draft = settle([], [pending(later)], { seams: { ...NULL_SEAMS, rules } });
      const match = { ruleId: rule.id, categoryId: CATEGORY.travel };
      expect(draft.rows.map((row) => row.suggestedCategory)).toEqual([match]);
    });
  });
});

describe('settlingPendingTransactions', () => {
  describe('aRowThatIsSurelyThePostedVersion', () => {
    const draft = settle([HELD], [later]);

    it('replacesItInsteadOfAddingARow', () => {
      expect(draft.rows.map(rowFate)).toEqual([ROW_FATE.replace]);
      expect(draft.months.map(({ added, replaced }) => [added, replaced])).toEqual([[0, 1]]);
    });

    it('isAddedBesideItWhenThePersonSaysSo', () => {
      const beside = replaceWithRow(draft, 2, false, NULL_SEAMS.transfers);
      expect(beside.months.map(({ added, replaced }) => [added, replaced])).toEqual([[1, 0]]);
    });
  });

  describe('aRowThatIsPossiblyThePostedVersion', () => {
    it('isAddedUntilThePersonSaysItReplaces', () => {
      const draft = settle([HELD], [tipped]);
      expect(draft.rows.map(rowFate)).toEqual([ROW_FATE.add]);
      const chosen = replaceWithRow(draft, 2, true, NULL_SEAMS.transfers);
      expect(chosen.rows.map(rowFate)).toEqual([ROW_FATE.replace]);
    });
  });

  describe('aRowStillPendingInTheNextFile', () => {
    it('isADuplicate', () => {
      const same = pending(posted('2026-12-03', 'Corner Cafe', -450));
      const [row] = settle([HELD], [same]).rows;
      expect([row?.isDuplicate, row?.isIncluded, row?.pendingMatch]).toEqual([true, false, null]);
    });
  });

  describe('aPendingRowThatPostedOnALaterDate', () => {
    const old = pending(posted('2026-12-03', 'Corner Cafe', -450));
    const fatesOf = (rows: readonly TransactionRow[], held: readonly HeldPending[] = []) =>
      settle(held, rows, { existing: asExisting([later]) }).rows.map((row) => [
        row.isDuplicate,
        rowFate(row),
      ]);

    it('isADuplicateOnceForEachPostedOne', () => {
      expect(fatesOf([old, old])).toEqual([
        [true, ROW_FATE.skip],
        [false, ROW_FATE.add],
      ]);
    });

    it('isNewWhenTheFileAlsoHoldsThePostedOne', () => {
      expect(fatesOf([later, old])).toEqual([
        [true, ROW_FATE.skip],
        [false, ROW_FATE.add],
      ]);
    });

    it('isNewOutsideTheWindow', () => {
      expect(fatesOf([{ ...old, date: localDate('2026-11-20') }])).toEqual([[false, ROW_FATE.add]]);
    });

    it('winsOverAPossibleMatchWithAnotherPendingOne', () => {
      const reworded = { ...HELD, description: 'Example Bistro' };
      expect(fatesOf([old], [reworded])).toEqual([[true, ROW_FATE.skip]]);
    });
  });

  describe('anIdenticalPurchaseAlreadyPosted', () => {
    it('isTheDuplicateWhileTheOtherRowSettlesThePendingOne', () => {
      const row = posted('2026-12-03', 'Corner Cafe', -450);
      const draft = settle([HELD], [row, row], { existing: asExisting([row]) });
      expect(draft.rows.map(rowFate)).toEqual([ROW_FATE.skip, ROW_FATE.replace]);
    });
  });

  describe('aPendingTransactionInALockedMonth', () => {
    const locked = { ...HELD, date: localDate('2026-11-30'), lockedMonth: NOVEMBER };
    const lockedMonths = [NOVEMBER];

    it.each([
      ['sure', later],
      ['possible', tipped],
    ])('isAlreadyCountedSoAnyMatchIsSkippedUntilKept', (_kind, row) => {
      const draft = settle([locked], [row], { lockedMonths });
      expect(draft.rows.map(rowFate)).toEqual([ROW_FATE.skip]);
      const kept = includeRow(draft, 2, true, NULL_SEAMS.transfers);
      expect(kept.rows.map(rowFate)).toEqual([ROW_FATE.add]);
    });

    it('isNeverReplaced', () => {
      const draft = settle([locked], [tipped], { lockedMonths });
      expect(replaceWithRow(draft, 2, true, NULL_SEAMS.transfers)).toBe(draft);
    });
  });

  describe('aPendingTransactionWhoseTransferIsInALockedMonth', () => {
    it('isNotReplacedButTheRowIsAdded', () => {
      const paired = { ...HELD, pairLockedMonth: NOVEMBER };
      const draft = settle([paired], [tipped], { lockedMonths: [NOVEMBER] });
      expect(draft.rows.map(rowFate)).toEqual([ROW_FATE.add]);
      expect(replaceWithRow(draft, 2, true, NULL_SEAMS.transfers)).toBe(draft);
    });
  });

  describe('aRowInALockedMonth', () => {
    it('isSkippedWhateverItMatches', () => {
      const row = posted('2026-11-30', 'Corner Cafe', -450);
      const draft = settle([HELD], [row], { lockedMonths: [NOVEMBER] });
      expect(draft.rows.map(rowFate)).toEqual([ROW_FATE.skip]);
      expect(replaceWithRow(draft, 2, true, NULL_SEAMS.transfers)).toBe(draft);
    });
  });

  describe('onlyPendingRowsAfterAGap', () => {
    it('sayNothingOfCoverage', () => {
      const account = {
        id: ACCOUNT_ID,
        provider: EQ_PROFILE.id,
        coveredThrough: localDate('2026-11-01'),
      };
      const { coverage } = settle([], [pending(later)], { account });
      expect(coverage).toEqual({ kind: COVERAGE_KIND.continuous });
    });
  });

  describe('thePendingChargeARowMatches', () => {
    it('doesNotCountTowardsRepeatedCharges', () => {
      const thresholds = { ...DEFAULT_SUSPICIOUS_THRESHOLDS, repeatCount: 2 };
      const flagsOf = (held: readonly HeldPending[], row: TransactionRow) =>
        settle(held, [row], { thresholds }).rows[0]?.suspicious;
      expect(flagsOf([HELD], later)).toEqual([]);
      expect(flagsOf([HELD], tipped)).toEqual([]);
      const unrelated = { ...HELD, id: id<'Transaction'>('00000000-0000-4000-8000-0000000000a2') };
      expect(flagsOf([HELD, unrelated], later)).toHaveLength(1);
    });
  });

  describe('aPendingRowThatCouldNotBeRead', () => {
    it('isCounted', () => {
      const draft = settle([], [{ kind: STATEMENT_ROW_KIND.unread, line: 2 }, later]);
      expect([draft.rows.length, draft.pendingUnread]).toEqual([1, 1]);
    });
  });
});
