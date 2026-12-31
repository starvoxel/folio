// ------------------------------
// import-rows.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  BUNDLED_PROFILES,
  confirmImportCommand,
  COVERAGE_KIND,
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  importAccounts,
  includeRow,
  id,
  localDate,
  money,
  NULL_SEAMS,
  stageForAccount,
  SUSPICIOUS_CODE,
  SUSPICIOUS_MESSAGES,
  yearMonth,
  type BudgetModel,
  type DraftRow,
  type ImportDraft,
  type PendingMatch,
  type YearMonth,
} from '@folio/core';
import { describe, expect, it } from 'vitest';

import { CHOSEN_FILE, countingIds, importBudget } from '#tests/support/import-budget.js';
import { inventedRuleId } from '#tests/support/invented-rules.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { run } from '#tests/support/run-command.js';
import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel, formatMonthLabel } from '../../../app/month-label.js';
import { IMPORT_TEXT, ROW_MARK_TEXT } from './import-messages.js';
import {
  canChoose,
  dataThroughAfter,
  IMPORT_WARNING,
  monthTexts,
  rowMarks,
  rowTexts,
  unresolvedAfter,
  warningsOf,
} from './import-rows.js';

const NOVEMBER = yearMonth('2026-11');
const LAST_ROW = localDate('2026-12-23');

/**
 * Stage the test file against the account that uses its provider.
 * @param model - The budget.
 * @param lockedMonths - The months that are closed.
 * @returns The draft.
 * @throws {Error} When it is refused, which is a mistake in the test.
 */
function stage(model: BudgetModel, lockedMonths: readonly YearMonth[] = []): ImportDraft {
  const [into] = importAccounts(model, BUNDLED_PROFILES);
  if (into === undefined) {
    throw new Error('No account');
  }
  const staged = stageForAccount(model, CHOSEN_FILE.contents, into, {
    importedOn: localDate('2026-12-31'),
    lockedMonths,
    thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
    seams: NULL_SEAMS,
  });
  if (!staged.ok) {
    throw new Error(staged.error);
  }
  return staged.value;
}

/**
 * @param draft - A draft.
 * @param row - Fields to change on its first row.
 * @returns The changed row.
 * @throws {Error} When the draft has no rows.
 */
function firstRow(draft: ImportDraft, row: Partial<DraftRow> = {}): DraftRow {
  const [first] = draft.rows;
  if (first === undefined) {
    throw new Error('No rows');
  }
  return { ...first, ...row };
}

const fresh = stage(importBudget());
const imported = run(importBudget(), confirmImportCommand(fresh, CHOSEN_FILE.hash, countingIds()));
const again = stage(imported);
const closed = stage(importBudget(), [NOVEMBER]);

const suggestion = {
  counterpart: {
    transactionId: id<'Transaction'>('dddddddd-0000-4000-8000-000000000001'),
    line: 0,
  },
  date: localDate('2026-11-28'),
  lockedMonth: null,
};
const transferRow = firstRow(fresh, { transferSuggestion: suggestion });
const lockedRow = firstRow(fresh, {
  transferSuggestion: { ...suggestion, lockedMonth: NOVEMBER },
});

/**
 * @param match - Fields of the pending transaction it matches.
 * @returns A row that surely replaces a pending transaction, with those fields changed.
 */
function matched(match: Partial<PendingMatch> = {}): DraftRow {
  return firstRow(fresh, {
    isReplacing: true,
    pendingMatch: {
      transactionId: suggestion.counterpart.transactionId,
      date: suggestion.date,
      description: 'Corner Cafe',
      amount: money(-450),
      isSure: true,
      lockedMonth: null,
      pairLockedMonth: null,
      changesSplit: false,
      isUncategorized: false,
      ...match,
    },
  });
}

const MATCH_TEXT = IMPORT_TEXT.pendingMatch(
  formatDayLabel(suggestion.date),
  'Corner Cafe',
  formatMoney(money(-450)),
);

describe('rowMarks', () => {
  describe('aRowThatReplacesAPendingTransaction', () => {
    it('saysSoOnceAndNamesItInTheTooltip', () => {
      expect(rowMarks(matched())).toEqual([
        { label: ROW_MARK_TEXT.replaces, tone: 'plain', tooltip: MATCH_TEXT },
      ]);
    });

    it('explainsAChangedSplitAndARowStillPending', () => {
      const row = { ...matched({ isSure: false, changesSplit: true }), isPending: true };
      expect(rowMarks(row)[0]?.tooltip).toBe(
        [MATCH_TEXT, IMPORT_TEXT.stillPending, IMPORT_TEXT.changesSplit].join(' '),
      );
    });
  });

  describe('aRowAddedBesideThePendingTransactionItMatches', () => {
    it('warnsOnlyWhenTheMatchIsNotSure', () => {
      const markOf = (isSure: boolean) => rowMarks({ ...matched({ isSure }), isReplacing: false });
      const tooltip = `${MATCH_TEXT} ${IMPORT_TEXT.addedBeside}`;
      expect(markOf(true)).toEqual([{ label: ROW_MARK_TEXT.pendingMatch, tone: 'plain', tooltip }]);
      expect(markOf(false)).toEqual([
        { label: ROW_MARK_TEXT.pendingMaybe, tone: 'warning', tooltip },
      ]);
    });
  });

  describe('aPendingRowThatIsAddedAnyway', () => {
    it('stillSaysItIsPending', () => {
      const beside = { ...matched({ isSure: false }), isReplacing: false, isPending: true };
      expect(rowMarks(beside)[0]?.tooltip).toContain(IMPORT_TEXT.stillPending);
      const kept = firstRow(again, { isIncluded: true, isPending: true });
      expect(rowMarks(kept)[0]).toEqual({
        label: ROW_MARK_TEXT.duplicateKept,
        tone: 'plain',
        tooltip: IMPORT_TEXT.stillPending,
      });
    });
  });

  describe('aRowAClosedMonthAlreadyCounts', () => {
    it('saysItIsSkippedAndCanBeKept', () => {
      const row = { ...matched({ lockedMonth: NOVEMBER }), isIncluded: false };
      const tooltip = `${MATCH_TEXT} ${IMPORT_TEXT.matchMonthClosed}`;
      expect(rowMarks(row)).toEqual([
        { label: ROW_MARK_TEXT.alreadyCounted, tone: 'plain', tooltip },
      ]);
      const unsure = { ...matched({ lockedMonth: NOVEMBER, isSure: false }), isIncluded: false };
      expect(rowMarks(unsure)).toEqual([
        { label: ROW_MARK_TEXT.maybeCounted, tone: 'warning', tooltip },
      ]);
      expect(canChoose(row)).toBe(true);
    });
  });

  describe('aRowWhoseMatchHasATransferInAClosedMonth', () => {
    it('saysSoAndOffersNoChoice', () => {
      const row = { ...matched({ isSure: false, pairLockedMonth: NOVEMBER }), isReplacing: false };
      expect(rowMarks(row)).toEqual([
        {
          label: ROW_MARK_TEXT.pendingMaybe,
          tone: 'warning',
          tooltip: [MATCH_TEXT, IMPORT_TEXT.addedBeside, IMPORT_TEXT.matchTransferClosed].join(' '),
        },
      ]);
      expect(canChoose(row)).toBe(false);
      expect(warningsOf({ ...fresh, rows: [row] }, 0).map(({ text }) => text)).toEqual([
        IMPORT_TEXT.pendingPairLocked(1, formatMonthLabel(NOVEMBER)),
      ]);
    });
  });

  describe('aPendingRow', () => {
    it('saysSoAndCanBeSkipped', () => {
      const row = firstRow(fresh, { isPending: true });
      const labels = (changes: Partial<DraftRow>): readonly string[] =>
        rowMarks({ ...row, ...changes }).map(({ label }) => label);
      expect(labels({})).toEqual([ROW_MARK_TEXT.pending]);
      expect(labels({ isIncluded: false })).toEqual([ROW_MARK_TEXT.pendingSkipped]);
      const { pendingMatch } = matched();
      expect(labels({ isIncluded: false, pendingMatch })).toEqual([ROW_MARK_TEXT.pendingSkipped]);
      expect(canChoose(row)).toBe(true);
    });
  });

  describe('aLikelyTransfer', () => {
    it('hasOnlyABadge', () => {
      expect(rowMarks(transferRow)[1]).toEqual({ label: ROW_MARK_TEXT.transfer, tone: 'plain' });
    });
  });

  describe('aLikelyTransferWithItsOtherSideInAClosedMonth', () => {
    it('isMarkedAsClosed', () => {
      expect(rowMarks(lockedRow)[1]?.label).toBe(ROW_MARK_TEXT.transferLocked);
    });
  });

  describe('eachFateOfARow', () => {
    it('hasItsOwnBadge', () => {
      const duplicate = firstRow(again);
      const lockedRow = closed.rows.find((row) => row.isInLockedMonth);
      expect(rowMarks(firstRow(fresh))[0]?.label).toBe(ROW_MARK_TEXT.toAdd);
      expect(rowMarks(duplicate)[0]?.label).toBe(ROW_MARK_TEXT.duplicate);
      expect(rowMarks({ ...duplicate, isIncluded: true })[0]?.label).toBe(
        ROW_MARK_TEXT.duplicateKept,
      );
      expect(lockedRow && rowMarks(lockedRow)[0]?.label).toBe(ROW_MARK_TEXT.locked);
    });
  });

  describe('aSuspiciousRow', () => {
    it('hasOneRedMarkThatSaysWhyForEachCheckThatTripped', () => {
      const marks = rowMarks(
        firstRow(fresh, {
          suspicious: [SUSPICIOUS_CODE.foreignCurrency, SUSPICIOUS_CODE.newMerchantLarge],
        }),
      );
      const { foreignCurrency, newMerchantLarge } = SUSPICIOUS_MESSAGES;
      const tooltip = `${foreignCurrency}; ${newMerchantLarge}`;
      expect(marks.slice(1)).toEqual([
        { label: ROW_MARK_TEXT.suspicious, tone: 'danger', tooltip },
      ]);
    });
  });
});

describe('canChoose', () => {
  describe('aDuplicate', () => {
    it('canBeKeptUnlessItsMonthIsClosed', () => {
      expect(canChoose(firstRow(again))).toBe(true);
      expect(canChoose(firstRow(again, { isInLockedMonth: true }))).toBe(false);
      expect(canChoose(firstRow(fresh))).toBe(false);
    });
  });
});

describe('rowTexts', () => {
  describe('aSuggestedCategory', () => {
    it('isShownByNameAndUncategorizedOtherwise', () => {
      const names = new Map(importBudget().categories.map((entry) => [entry.id, entry.name]));
      const [income] = names.keys();
      expect(rowTexts(firstRow(fresh), names).category).toBe(IMPORT_TEXT.uncategorized);
      if (income === undefined) {
        throw new Error('The budget has no category');
      }
      const suggestedCategory = { ruleId: inventedRuleId(1), categoryId: income };
      expect(rowTexts(firstRow(fresh, { suggestedCategory }), names).category).toBe('Income');
    });
  });

  describe('aRowThatReplacesAPendingTransaction', () => {
    it('leavesTheCategory', () => {
      expect(rowTexts(matched(), new Map()).category).toBe(IMPORT_TEXT.keepsCategory);
      const text = rowTexts(matched({ isUncategorized: true }), new Map()).category;
      expect(text).toBe(IMPORT_TEXT.uncategorized);
    });
  });

  describe('moneyOut', () => {
    it('isNegativeSoAWrongSignShows', () => {
      const out = fresh.rows.find((row) => row.amount < 0);
      expect(out && rowTexts(out, new Map()).amount).toMatch(/^-\$/u);
    });
  });
});

describe('monthTexts', () => {
  describe('aMonth', () => {
    it('countsItsRows', () => {
      const [month] = fresh.months;
      expect(month && monthTexts(month)).toMatchObject({
        month: formatMonthLabel(NOVEMBER),
        added: String(fresh.rows.filter((row) => row.month === NOVEMBER).length),
        skipped: '0',
      });
    });
  });
});

describe('warningsOf', () => {
  describe('likelyTransfers', () => {
    it('warnNamingEachClosedMonthOnceAndNotForOpenOnes', () => {
      expect(warningsOf({ ...fresh, rows: [transferRow] }, 0)).toEqual([]);
      expect(warningsOf({ ...fresh, rows: [lockedRow, lockedRow] }, 0)).toEqual([
        {
          id: IMPORT_WARNING.lockedTransfers,
          text: IMPORT_TEXT.lockedTransfers(2, formatMonthLabel(NOVEMBER)),
        },
      ]);
    });
  });

  describe('aPlainFirstImport', () => {
    it('hasNone', () => {
      expect(warningsOf(fresh, 0)).toEqual([]);
    });
  });

  describe('everythingAtOnce', () => {
    it('listsTheGapThenTheClosedMonthThenThePendingOnes', () => {
      const [coveredThrough, firstDate] = [localDate('2026-10-01'), localDate('2026-11-02')];
      const warnings = warningsOf(
        {
          ...closed,
          rows: [...closed.rows, matched({ lockedMonth: NOVEMBER, isSure: false })],
          pendingUnread: 1,
          coverage: { kind: COVERAGE_KIND.gap, coveredThrough, firstDate },
        },
        2,
      );
      const skipped = closed.rows.filter((row) => row.isInLockedMonth).length;
      expect(warnings.map((warning) => warning.text)).toEqual([
        IMPORT_TEXT.gap(formatDayLabel(coveredThrough), formatDayLabel(firstDate)),
        IMPORT_TEXT.lockedRows(skipped),
        IMPORT_TEXT.pendingLocked(1, formatMonthLabel(NOVEMBER)),
        IMPORT_TEXT.unresolved(2),
        IMPORT_TEXT.pendingRows(1),
      ]);
    });
  });
});

describe('dataThroughAfter', () => {
  describe('aDraftThatAddsRows', () => {
    it('isItsLatestRowOrWhatWasThere', () => {
      const later = localDate('2027-01-05');
      expect(dataThroughAfter(fresh, null)).toBe(LAST_ROW);
      expect(dataThroughAfter(fresh, later)).toBe(later);
    });
  });

  describe('aDraftThatAddsNone', () => {
    it('staysWhereItWas', () => {
      const [first] = again.rows;
      expect(dataThroughAfter(again, null)).toBeNull();
      expect(
        dataThroughAfter(includeRow(again, first?.line ?? 0, true, NULL_SEAMS.transfers), null),
      ).toBe(first?.date);
    });
  });
});

describe('aDraftOfOnlyPendingRows', () => {
  describe('itsDates', () => {
    it('doNotMoveHowFarTheDataRuns', () => {
      const rows = fresh.rows.map((row) => ({ ...row, isPending: true }));
      expect(dataThroughAfter({ ...fresh, rows }, null)).toBeNull();
    });
  });
});

describe('unresolvedAfter', () => {
  const [oldest] = fresh.rows.toSorted((a, b) => (a.date < b.date ? -1 : 1));
  const old = localDate('2026-11-01');
  const hold = {
    ...inventedTransaction(1, fresh.accountId, old),
    id: suggestion.counterpart.transactionId,
    pending: true,
  };
  const model = { ...importBudget(), transactions: [hold] };

  describe('anOldPendingTransaction', () => {
    it('countsUnlessARowReplacesIt', () => {
      expect(unresolvedAfter(fresh, model, null)).toBe(1);
      const rows = [matched(), ...fresh.rows.slice(1)];
      expect(unresolvedAfter({ ...fresh, rows }, model, null)).toBe(0);
    });
  });

  describe('anOldPendingRowOfTheFile', () => {
    it('countsToo', () => {
      const rows = fresh.rows.map((row) =>
        row === oldest ? { ...row, date: old, isPending: true } : row,
      );
      expect(unresolvedAfter({ ...fresh, rows }, importBudget(), null)).toBe(1);
    });
  });
});
