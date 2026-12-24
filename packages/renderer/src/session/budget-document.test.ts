// ------------------------------
// budget-document.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  applyCommand,
  BUNDLED_PROFILES,
  COMMAND_KIND,
  confirmImportCommand,
  createBudget,
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  encodeFolio,
  FAILURE,
  fixedClock,
  id,
  importAccounts,
  localDate,
  money,
  SHIPPED_REGISTRY,
  stageForAccount,
  TRANSFER_COMMAND,
  yearMonth,
} from '@folio/core';
import {
  createHostFileStore,
  createMockHost,
  FILE_EVENT_KIND,
  LOGGED_RECORD,
  SAVE_TRIGGER,
  TRANSFER_REFUSAL_REASON,
  type FileEvent,
  type FileRef,
} from '@folio/host-api';

import {
  CHOSEN_FILE,
  countingIds,
  IMPORT_ACCOUNT,
  importBudget,
} from '#tests/support/import-budget.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { unwrapResult } from '../../../core/src/support/result.js';
import { STATEMENT_ROW_KIND } from '../../../core/src/modules/household/import/read-statement.js';
import { createBudgetDocument, SAVE_STATUS, saveStatusOf } from './budget-document.js';
import { createFileSession } from './file-session.js';
import { webDigest } from './web-digest.js';

const where: FileRef = { path: '/data/Household 2027.folio', name: 'Household 2027.folio' };
// Typed by its use, so it fits the command context before and after the category check exists.
const context = {
  lockedMonths: [],
  modulesReferencing: () => [],
  registry: SHIPPED_REGISTRY,
  isCategoryUsed: () => false,
};
const accountId = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');

/**
 * @param report - Takes each event the session logs.
 * @returns A document on a newly created file in a mock host, with the host and session.
 */
async function setup(report: (event: FileEvent) => void = () => undefined) {
  const host = createMockHost();
  const session = createFileSession({
    store: createHostFileStore(host),
    digest: webDigest,
    clock: fixedClock(localDate('2026-11-28')),
    appVersion: '0.0.0-test',
    chooseSaveLocation: () => Promise.resolve(where),
    report,
  });
  const created = await session.create('Household 2027');
  if (!created.ok) {
    throw new Error('Expected the file to be created');
  }
  const opened = created.value;
  return { host, session, opened, document: createBudgetDocument(session, opened, () => context) };
}

describe('BudgetDocument', () => {
  describe('deletingAnAccountACarriedModuleMentions', () => {
    it('isRefusedNamingTheModuleAndLogged', async () => {
      const clock = fixedClock(localDate('2026-11-28'));
      const added = applyCommand(
        createBudget('Household 2027', clock),
        { kind: COMMAND_KIND.addAccount, id: accountId, name: 'Everyday', type: 'chequing' },
        context,
      );
      if (!added.ok) {
        throw new Error('Expected the account to be added');
      }
      const bytes = await encodeFolio(added.value.model, {
        digest: webDigest,
        carriedModules: {
          garden: {
            version: 4,
            parts: [
              {
                name: 'beds',
                file: 'garden/beds.json',
                kind: 'json',
                bytes: new TextEncoder().encode(`[{"account":"${accountId}"}]`),
              },
            ],
          },
        },
      });
      const events: FileEvent[] = [];
      const session = createFileSession({
        store: createHostFileStore(createMockHost({ files: { [where.path]: bytes } })),
        digest: webDigest,
        clock,
        appVersion: '0.0.0-test',
        chooseSaveLocation: () => Promise.resolve(where),
        report: (event) => events.push(event),
      });
      const opened = await session.open(where);
      if (!opened.ok) {
        throw new Error('Expected the file to open');
      }
      const document = createBudgetDocument(session, opened.value, () => ({
        ...context,
        modulesReferencing: (account) => session.modulesReferencing(account),
      }));

      const refused = document.dispatch({ kind: COMMAND_KIND.deleteAccount, id: accountId });

      expect(!refused.ok && refused.error).toEqual({
        code: FAILURE.referencedByModule,
        modules: ['garden'],
      });
      expect(document.store.getState().model.accounts).toHaveLength(1);
      expect(events.at(-1)).toEqual({
        kind: FILE_EVENT_KIND.referenceRefused,
        record: LOGGED_RECORD.account,
        id: accountId,
        module: 'garden',
      });
    });
  });

  describe('importingTheOtherSideOfATransfer', () => {
    it('suggestsThePairInThePreviewAndStoresNothingAboutIt', async () => {
      const { session, opened } = await setup();
      const before = importBudget();
      const moved = CHOSEN_FILE.contents.rows.find((row) => row.kind === STATEMENT_ROW_KIND.posted);
      const [into] = importAccounts(before, BUNDLED_PROFILES);
      if (moved === undefined || into === undefined) {
        throw new Error('The test budget and file are not empty');
      }
      const amount = money(moved.amount * -1);
      const base = inventedTransaction(1, IMPORT_ACCOUNT.other.id, moved.date);
      const other = { ...base, amount, lines: base.lines.map((line) => ({ ...line, amount })) };
      const model = { ...before, transactions: [other] };
      const document = createBudgetDocument(session, { ...opened, model }, () => context);

      const draft = unwrapResult(
        stageForAccount(model, CHOSEN_FILE.contents, into, {
          lockedMonths: document.lockedMonths(),
          thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
          seams: document.importSeams(),
        }),
      );
      const suggested = draft.rows.map((row) => row.transferSuggestion?.counterpart ?? null);
      expect(suggested.filter((ref) => ref !== null)).toEqual([
        { transactionId: other.id, line: 0 },
      ]);
      expect(document.store.getState().model).toBe(model);
      expect(document.findTransfers(model)).toEqual([]);

      document.dispatch(confirmImportCommand(draft, CHOSEN_FILE.hash, countingIds()));
      expect(document.findTransfers(document.store.getState().model)).toHaveLength(1);
      expect(document.store.getState().model.transfers).toEqual([]);
    });
  });

  describe('aPairAcrossAClosedMonth', () => {
    it('isRefusedAndLogsOnlyTheReason', async () => {
      const events: FileEvent[] = [];
      const { session, opened } = await setup((event) => events.push(event));
      const model = importBudget();
      const [from, to] = [
        inventedTransaction(1, IMPORT_ACCOUNT.other.id, localDate('2026-11-30')),
        inventedTransaction(2, IMPORT_ACCOUNT.matching.id, localDate('2026-12-01')),
      ];
      const amount = money(from.amount * -1);
      const received = { ...to, amount, lines: to.lines.map((line) => ({ ...line, amount })) };
      const document = createBudgetDocument(
        session,
        { ...opened, model: { ...model, transactions: [from, received] } },
        () => ({ ...context, lockedMonths: [yearMonth('2026-11')] }),
      );
      const refused = document.dispatch({
        kind: TRANSFER_COMMAND.confirmPair,
        id: id<'TransferDecision'>('dddddddd-0000-4000-8000-000000000009'),
        from: { transactionId: from.id, line: 0 },
        to: { transactionId: received.id, line: 0 },
      });
      expect(!refused.ok && refused.error.code).toBe(FAILURE.monthLocked);
      expect(events.at(-1)).toEqual({
        kind: FILE_EVENT_KIND.transferRefused,
        reason: TRANSFER_REFUSAL_REASON.monthLocked,
      });
    });
  });

  describe('aNewlyOpenedFile', () => {
    it('isCleanWithItsModel', async () => {
      const { document } = await setup();
      expect(document.store.getState().dirty).toBe(false);
      expect(document.store.getState().model.accounts).toEqual([]);
    });
  });

  describe('aCommandThatSucceeds', () => {
    it('changesTheModelMarksItDirtyAndTellsSubscribers', async () => {
      const { document } = await setup();
      let notified = 0;
      document.store.subscribe(() => (notified += 1));
      const result = document.dispatch({
        kind: COMMAND_KIND.addAccount,
        id: accountId,
        name: 'Everyday',
        type: 'chequing',
      });
      expect(result.ok).toBe(true);
      expect(document.store.getState().model.accounts).toHaveLength(1);
      expect(document.store.getState().dirty).toBe(true);
      expect(notified).toBe(1);
    });
  });

  describe('aRefusedCommand', () => {
    it('changesNothingAndStaysClean', async () => {
      const { document } = await setup();
      const before = document.store.getState();
      const result = document.dispatch({ kind: COMMAND_KIND.deleteAccount, id: accountId });
      expect(result).toEqual({ ok: false, error: { code: FAILURE.unknownAccount } });
      expect(document.store.getState()).toBe(before);
    });
  });

  describe('save', () => {
    it('writesTheModelAndMakesTheDocumentCleanAgain', async () => {
      const { document, host } = await setup();
      document.dispatch({
        kind: COMMAND_KIND.addAccount,
        id: accountId,
        name: 'Everyday',
        type: 'chequing',
      });
      document.dispatch({
        kind: COMMAND_KIND.setStartingBalance,
        id: accountId,
        entered: money(100_00),
      });
      expect((await document.save(SAVE_TRIGGER.manual)).ok).toBe(true);
      expect(document.store.getState().dirty).toBe(false);
      expect(host.controls.fileBytes(where.path)).toBeDefined();
    });

    it('keepsTheDocumentDirtyWhenTheFileChangedOnDisk', async () => {
      const { document, host } = await setup();
      document.dispatch({
        kind: COMMAND_KIND.addAccount,
        id: accountId,
        name: 'Everyday',
        type: 'chequing',
      });
      host.controls.putFile(where.path, new Uint8Array([1]));
      expect(await document.save(SAVE_TRIGGER.manual)).toEqual({
        ok: false,
        error: { kind: 'changedOnDisk' },
      });
      expect(document.store.getState().dirty).toBe(true);
      expect(saveStatusOf(document.store.getState())).toBe(SAVE_STATUS.failed);
    });

    it('showsSavingWhileItRunsThenSaved', async () => {
      const { document } = await setup();
      document.dispatch({
        kind: COMMAND_KIND.addAccount,
        id: accountId,
        name: 'Everyday',
        type: 'chequing',
      });
      expect(saveStatusOf(document.store.getState())).toBe(SAVE_STATUS.unsaved);
      const saving = document.save(SAVE_TRIGGER.manual);
      expect(saveStatusOf(document.store.getState())).toBe(SAVE_STATUS.saving);
      await saving;
      expect(saveStatusOf(document.store.getState())).toBe(SAVE_STATUS.saved);
    });
  });

  describe('aCommandWhileASaveIsRunning', () => {
    it('leavesTheDocumentDirtyBecauseTheSavedModelIsOlder', async () => {
      const { document } = await setup();
      document.dispatch({
        kind: COMMAND_KIND.addAccount,
        id: accountId,
        name: 'Everyday',
        type: 'chequing',
      });
      const saving = document.save(SAVE_TRIGGER.manual);
      document.dispatch({
        kind: COMMAND_KIND.updateAccount,
        id: accountId,
        changes: { name: 'Main' },
      });
      await saving;
      expect(document.store.getState().dirty).toBe(true);
    });
  });
});
