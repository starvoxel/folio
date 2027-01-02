// ------------------------------
// pending-import.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import {
  applyCommand,
  type CommandOutcome,
} from '../../packages/core/src/commands/apply-command.js';
import { applyChangeSet, invertChangeSet } from '../../packages/core/src/commands/change-set.js';
import { localDate } from '../../packages/core/src/domain/local-date.js';
import { decodeFolio, encodeFolio } from '../../packages/core/src/file/codec.js';
import { testDigest } from '../../packages/core/src/file/test-digest.js';
import {
  accountActivity,
  coveredThrough,
} from '../../packages/core/src/modules/household/account-balance.js';
import { profilesOf } from '../../packages/core/src/modules/household/import/bundled-profiles.js';
import { confirmImportCommand } from '../../packages/core/src/modules/household/import/confirm-import.js';
import {
  importAccounts,
  stageForAccount,
} from '../../packages/core/src/modules/household/import/import-account.js';
import { readImportFile } from '../../packages/core/src/modules/household/import/import-file.js';
import { NULL_SEAMS } from '../../packages/core/src/modules/household/import/import-seams.js';
import { pendingTransactions } from '../../packages/core/src/modules/household/pending-transactions.js';
import { PREFERENCE_COMMAND } from '../../packages/core/src/modules/household/preference-commands.js';
import { CATEGORY_SET_BY } from '../../packages/core/src/modules/household/transaction.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';
import { unwrapResult } from '../../packages/core/src/support/result.js';
import { OWN_PROFILE } from '../support/csv-import-profiles.js';
import { countingIds, IMPORT_ACCOUNT, importBudget } from '../support/import-budget.js';
import { contextWith, run } from '../support/run-command.js';

const FIRST = new URL('../fixtures/csv/pending-first.csv', import.meta.url);
const POSTED = new URL('../fixtures/csv/pending-then-posted.csv', import.meta.url);
const ACCOUNT_ID = IMPORT_ACCOUNT.unset.id;
const start = run(importBudget(), {
  kind: PREFERENCE_COMMAND.saveProviderProfile,
  profile: OWN_PROFILE,
});

let root = '';
let ids = countingIds();

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'folio-pending-'));
  ids = countingIds();
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/**
 * Import a file as the dialog does, keeping every choice it starts with.
 * @param model - The budget.
 * @param file - The file.
 * @param on - The day of the import.
 * @returns What the import changed.
 */
async function importFile(
  model: BudgetModel,
  file: URL | string,
  on = '2026-12-21',
): Promise<CommandOutcome> {
  const bytes = new Uint8Array(await readFile(file));
  const profiles = profilesOf(model.householdPreferences);
  const into = importAccounts(model, profiles).find(({ account }) => account.id === ACCOUNT_ID);
  if (into === undefined) {
    throw new Error('No account');
  }
  const draft = unwrapResult(
    stageForAccount(model, unwrapResult(readImportFile(bytes, profiles)), into, {
      importedOn: localDate(on),
      lockedMonths: [],
      thresholds: model.householdPreferences.suspiciousThresholds,
      seams: NULL_SEAMS,
    }),
  );
  const command = confirmImportCommand(draft, await testDigest(bytes), ids);
  return unwrapResult(applyCommand(model, command, contextWith()));
}

/**
 * Save a budget to a real file and open it again.
 * @param model - The budget.
 * @returns The budget as opened.
 */
async function reopen(model: BudgetModel): Promise<BudgetModel> {
  const path = join(root, 'Household 2027.folio');
  await writeFile(
    path,
    await encodeFolio(model, { registry: SHIPPED_REGISTRY, digest: testDigest }),
  );
  const bytes = new Uint8Array(await readFile(path));
  return unwrapResult(await decodeFolio(bytes, { registry: SHIPPED_REGISTRY, digest: testDigest }))
    .model;
}

/**
 * @param model - The budget.
 * @returns How far the account's data runs.
 */
function through(model: BudgetModel): string | null {
  return coveredThrough(accountActivity(model, ACCOUNT_ID));
}

describe('importingPendingRowsThenThePostedOnes', () => {
  describe('theFirstFile', () => {
    it('keepsThemPendingThroughASaveWithoutMovingTheDataForward', async () => {
      const { model } = await importFile(start, FIRST);
      const opened = await reopen(model);
      expect(opened).toEqual(model);
      expect(pendingTransactions(opened, ACCOUNT_ID)).toHaveLength(4);
      expect(through(opened)).toBe('2026-12-01');
    });

    it('addsNothingTheSecondTime', async () => {
      const { model } = await importFile(start, FIRST);
      const again = await importFile(model, FIRST);
      expect(again.model.transactions).toEqual(model.transactions);
    });
  });

  describe('thePostedFile', () => {
    it('takesThePlaceOfEachSureOneAndKeepsItsCategory', async () => {
      const { model } = await importFile(start, FIRST);
      const categoryId = model.categories[0]?.id ?? null;
      const categorized = {
        ...model,
        transactions: model.transactions.map((row) => ({
          ...row,
          lines: row.lines.map((line) => ({
            ...line,
            categoryId,
            setBy: CATEGORY_SET_BY.manual,
          })),
        })),
      };
      const { model: after } = await importFile(await reopen(categorized), POSTED);
      const cafes = after.transactions.filter((row) => row.description === 'Corner Cafe');
      expect(cafes.map((row) => [row.date, row.pending, row.lines[0]?.categoryId])).toEqual([
        ['2026-12-05', false, categoryId],
        ['2026-12-05', false, categoryId],
      ]);
      expect(through(after)).toBe('2026-12-20');
    });

    it('leavesTheOthersOverdueAndAddsNothingTheSecondTime', async () => {
      const { model } = await importFile(start, FIRST);
      const { model: after } = await importFile(model, POSTED);
      expect(
        pendingTransactions(after, ACCOUNT_ID).map((row) => [
          row.transaction.description,
          row.isUnresolved,
        ]),
      ).toEqual([
        ['Example Bistro', true],
        ['Fuel Stop Hold', true],
      ]);
      const again = await importFile(after, POSTED);
      expect(again.model.transactions).toEqual(after.transactions);
    });

    it('isNotUndoneByImportingTheFirstFileAgain', async () => {
      const { model } = await importFile(start, FIRST);
      const { model: after } = await importFile(model, POSTED);
      const again = await importFile(after, FIRST);
      expect(again.model.transactions).toEqual(after.transactions);
    });

    it('isUndoneExactly', async () => {
      const { model } = await importFile(start, FIRST);
      const { model: after, changeSet } = await importFile(model, POSTED);
      expect(applyChangeSet(after, invertChangeSet(changeSet), SHIPPED_REGISTRY)).toEqual(model);
    });
  });
});

describe('importingAFileThatNoLongerHasAPendingRow', () => {
  const grocer = '2026-12-01,Invented Grocer,,-45.10,Posted';
  const cafe = '2026-12-01,Corner Cafe,,-4.50,Pending';
  const hold = '2026-12-01,Fuel Stop Hold,,-100.00,Pending';

  /**
   * @param rows - The rows of a file.
   * @returns Where it was written.
   */
  async function bankFile(...rows: readonly string[]): Promise<string> {
    const path = join(root, 'bank.csv');
    await writeFile(path, ['Posted Date,Payee,Memo,Amount,Status', ...rows].join('\n'));
    return path;
  }

  /** @returns The budget after the imports of the 1st and the 2nd, both listing two pending rows. */
  async function listedTwice(): Promise<BudgetModel> {
    const first = await importFile(start, await bankFile(grocer, cafe, hold), '2026-12-01');
    const second = await importFile(first.model, await bankFile(grocer, cafe, hold), '2026-12-02');
    return reopen(second.model);
  }

  const namesOf = (model: BudgetModel): readonly (readonly [string, boolean])[] =>
    model.transactions.map((row) => [row.description, row.pending]);

  describe('moreThanFiveDaysAfterTheLastThatDid', () => {
    it('settlesTheOneThatPostedClearsTheOtherAndUndoRestoresBoth', async () => {
      const model = await listedTwice();
      const file = await bankFile(grocer, '2026-12-04,Corner Cafe,,-4.50,Posted');
      const { model: after, changeSet } = await importFile(model, file, '2026-12-10');
      expect(namesOf(after)).toEqual([
        ['Invented Grocer', false],
        ['Corner Cafe', false],
      ]);
      expect(applyChangeSet(after, invertChangeSet(changeSet), SHIPPED_REGISTRY)).toEqual(model);
    });
  });

  describe('fiveDaysAfterTheLastThatDid', () => {
    it('clearsNothing', async () => {
      const file = await bankFile(grocer, '2026-12-04,Corner Cafe,,-4.50,Posted');
      const { model } = await importFile(await listedTwice(), file, '2026-12-07');
      expect(namesOf(model)).toContainEqual(['Fuel Stop Hold', true]);
    });
  });
});
