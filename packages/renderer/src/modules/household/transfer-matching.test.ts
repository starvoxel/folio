// ------------------------------
// transfer-matching.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  BUNDLED_PROFILES,
  confirmImportCommand,
  createBudget,
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  fixedClock,
  id,
  importAccounts,
  INCOME_CATEGORY_ID,
  localDate,
  money,
  stageForAccount,
  yearMonth,
  type BudgetModel,
  type TransferMatch,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import {
  createHostFileStore,
  createMockHost,
  FILE_EVENT_KIND,
  type FileEvent,
  type FileRef,
} from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import {
  CHOSEN_FILE,
  countingIds,
  IMPORT_ACCOUNT,
  importBudget,
} from '#tests/support/import-budget.js';
import { describedAs, inventedRule } from '#tests/support/invented-rules.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { contextWith } from '#tests/support/run-command.js';
import { isTransactionRow } from '../../../../core/src/modules/household/import/read-statement.js';
import { unwrapResult } from '../../../../core/src/support/result.js';
import { createBudgetDocument, type BudgetDocument } from '../../session/budget-document.js';
import { createFileSession } from '../../session/file-session.js';
import { webDigest } from '../../session/web-digest.js';
import {
  createTransferMatching,
  importSeamsOf,
  likelyTransfers,
  type TransferSearch,
} from './transfer-matching.js';

const model = createBudget('Household 2027', fixedClock(localDate('2026-12-24')), SHIPPED_REGISTRY);
const LOCKED = yearMonth('2026-10');
const ROW = {
  accountId: id<'Account'>('ac000000-0000-4000-8000-000000000001'),
  date: localDate('2026-11-02'),
  description: 'Secret merchant',
  amount: money(123_456),
};
const side = {
  ref: { transactionId: id<'Transaction'>('dddddddd-0000-4000-8000-000000000001'), line: 0 },
  ...ROW,
};
const match: TransferMatch = {
  from: side,
  to: side,
  daysApart: 0,
  isBest: true,
  lockedMonth: null,
};

/**
 * @param search - The searches to run.
 * @returns The matching and what it logged.
 */
function setup(search: Partial<TransferSearch>) {
  const logged: FileEvent[] = [];
  const fail = (): never => {
    throw new Error('Not expected');
  };
  const matching = createTransferMatching(
    (event) => {
      logged.push(event);
    },
    { find: fail, seam: fail, ...search },
  );
  return { logged, matching };
}

/**
 * @param held - What the budget holds.
 * @returns A document over it, on a new file in a mock host.
 */
async function openDocument(held: BudgetModel): Promise<BudgetDocument> {
  const file: FileRef = { path: '/data/Household 2027.folio', name: 'Household 2027.folio' };
  const session = createFileSession({
    registry: SHIPPED_REGISTRY,
    store: createHostFileStore(createMockHost()),
    digest: webDigest,
    clock: fixedClock(localDate('2026-12-24')),
    appVersion: '0.0.0-test',
    chooseSaveLocation: () => Promise.resolve(file),
    report: () => undefined,
  });
  const opened = unwrapResult(await session.create('Household 2027'));
  return createBudgetDocument(session, { ...opened, model: held }, contextWith, []);
}

describe('createTransferMatching', () => {
  describe('aSearch', () => {
    it('logsOnlyCountsAndTheTime', () => {
      const found = [match, { ...match, lockedMonth: LOCKED }];
      const { logged, matching } = setup({ find: () => found });
      expect(matching.find(model, [])).toBe(found);
      expect(logged).toMatchObject([
        { kind: FILE_EVENT_KIND.transfersMatched, suggested: 1, locked: 1 },
      ]);
      expect(logged.map((line) => Object.keys(line).length)).toEqual([4]);
    });
  });

  describe('theSameBudgetAskedAgain', () => {
    it('isSearchedAndLoggedOnceUntilItOrTheLocksChange', () => {
      const { logged, matching } = setup({ find: () => [match] });
      matching.find(model, []);
      matching.find(model, []);
      expect(logged).toHaveLength(1);
      matching.find(model, [LOCKED]);
      matching.find({ ...model }, [LOCKED]);
      expect(logged).toHaveLength(3);
    });
  });

  describe('aSearchThatFails', () => {
    it('logsItAndSuggestsNothing', () => {
      const { logged, matching } = setup({});
      expect(matching.find(model, [])).toEqual([]);
      expect(matching.seam(model, []).suggestTransfers([ROW, ROW])).toEqual([null, null]);
      const failed = { kind: FILE_EVENT_KIND.transferMatchFailed };
      expect(logged).toEqual([failed, failed]);
    });
  });
});

describe('importSeamsOf', () => {
  describe('importingWhatARuleKnows', () => {
    it('categorizesTheRowsItFitsAndNamesTheRule', async () => {
      const rule = inventedRule(1, [describedAs('e')], { categoryId: INCOME_CATEGORY_ID });
      const model = { ...importBudget(), rules: [rule] };
      const [into] = importAccounts(model, BUNDLED_PROFILES);
      if (into === undefined) {
        throw new Error('The test budget is not empty');
      }
      const document = await openDocument(model);
      const draft = unwrapResult(
        stageForAccount(model, CHOSEN_FILE.contents, into, {
          importedOn: localDate('2026-12-24'),
          lockedMonths: [],
          thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
          seams: importSeamsOf(document),
        }),
      );
      const match = { ruleId: rule.id, categoryId: INCOME_CATEGORY_ID };
      expect(draft.rows.map((row) => row.suggestedCategory)).toEqual(
        draft.rows.map((row) => (/e/iu.test(row.description) ? match : null)),
      );
      expect(draft.rows.some((row) => row.suggestedCategory !== null)).toBe(true);
    });
  });

  describe('importingTheOtherSideOfATransfer', () => {
    it('suggestsThePairInThePreviewAndStoresNothingAboutIt', async () => {
      const before = importBudget();
      const moved = CHOSEN_FILE.contents.rows.find(isTransactionRow);
      const [into] = importAccounts(before, BUNDLED_PROFILES);
      if (moved === undefined || into === undefined) {
        throw new Error('The test budget and file are not empty');
      }
      const amount = money(moved.amount * -1);
      const base = inventedTransaction(1, IMPORT_ACCOUNT.other.id, moved.date);
      const other = { ...base, amount, lines: base.lines.map((line) => ({ ...line, amount })) };
      const model = { ...before, transactions: [other] };
      const document = await openDocument(model);

      const draft = unwrapResult(
        stageForAccount(model, CHOSEN_FILE.contents, into, {
          importedOn: moved.date,
          lockedMonths: document.lockedMonths(),
          thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
          seams: importSeamsOf(document),
        }),
      );
      const suggested = draft.rows.map((row) => row.transferSuggestion?.counterpart ?? null);
      expect(suggested.filter((ref) => ref !== null)).toEqual([
        { transactionId: other.id, line: 0 },
      ]);
      expect(document.store.getState().model).toBe(model);
      expect(likelyTransfers(document, document.store.getState().model)).toEqual([]);

      document.dispatch(confirmImportCommand(draft, CHOSEN_FILE.hash, countingIds()));
      expect(likelyTransfers(document, document.store.getState().model)).toHaveLength(1);
      expect(document.store.getState().model.transfers).toEqual([]);
    });
  });
});
