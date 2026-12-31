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
  NULL_SEAMS,
  stageForAccount,
  SUSPICIOUS_CODE,
  SUSPICIOUS_MESSAGES,
  yearMonth,
  type BudgetModel,
  type DraftRow,
  type ImportDraft,
  type YearMonth,
} from '@folio/core';
import { describe, expect, it } from 'vitest';

import { CHOSEN_FILE, countingIds, importBudget } from '#tests/support/import-budget.js';
import { inventedRuleId } from '#tests/support/invented-rules.js';
import { run } from '#tests/support/run-command.js';
import { formatDayLabel, formatMonthLabel } from '../../../app/month-label.js';
import { IMPORT_TEXT, ROW_MARK_TEXT } from './import-messages.js';
import {
  canChoose,
  dataThroughAfter,
  IMPORT_WARNING,
  monthTexts,
  rowMarks,
  rowTexts,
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

describe('rowMarks', () => {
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
    it('saysWhyForEachCheckThatTripped', () => {
      const marks = rowMarks(
        firstRow(fresh, {
          suspicious: [SUSPICIOUS_CODE.foreignCurrency, SUSPICIOUS_CODE.newMerchantLarge],
        }),
      );
      expect(marks.slice(1).map((mark) => mark.detail)).toEqual([
        SUSPICIOUS_MESSAGES.foreignCurrency,
        SUSPICIOUS_MESSAGES.newMerchantLarge,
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
      expect(warningsOf({ ...fresh, rows: [transferRow] })).toEqual([]);
      expect(warningsOf({ ...fresh, rows: [lockedRow, lockedRow] })).toEqual([
        {
          id: IMPORT_WARNING.lockedTransfers,
          text: IMPORT_TEXT.lockedTransfers(2, formatMonthLabel(NOVEMBER)),
        },
      ]);
    });
  });

  describe('aPlainFirstImport', () => {
    it('hasNone', () => {
      expect(warningsOf(fresh)).toEqual([]);
    });
  });

  describe('everythingAtOnce', () => {
    it('listsTheGapThenTheClosedMonthThenThePendingRows', () => {
      const [coveredThrough, firstDate] = [localDate('2026-10-01'), localDate('2026-11-02')];
      const warnings = warningsOf({
        ...closed,
        pendingDropped: 1,
        coverage: { kind: COVERAGE_KIND.gap, coveredThrough, firstDate },
      });
      const skipped = closed.rows.filter((row) => row.isInLockedMonth).length;
      expect(warnings.map((warning) => warning.text)).toEqual([
        IMPORT_TEXT.gap(formatDayLabel(coveredThrough), formatDayLabel(firstDate)),
        IMPORT_TEXT.lockedRows(skipped),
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
