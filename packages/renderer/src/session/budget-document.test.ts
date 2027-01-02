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
  CATEGORY_COMMAND,
  COMMAND_KIND,
  createBudget,
  encodeFolio,
  FAILURE,
  fixedClock,
  HOUSEHOLD_MODULE,
  id,
  localDate,
  money,
  NETWORTH_MODULE,
  type CarriedModules,
  type Command,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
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

import { createBudgetDocument, SAVE_STATUS, saveStatusOf } from './budget-document.js';
import { createFileSession } from './file-session.js';
import { webDigest } from './web-digest.js';
import { carriedMentioning } from '#tests/support/carried-modules.js';

const where: FileRef = { path: '/data/Household 2027.folio', name: 'Household 2027.folio' };
// Typed by its use, so it fits the command context before and after the category check exists.
const context = {
  lockedMonths: [],
  registry: SHIPPED_REGISTRY,
  isCategoryUsed: () => false,
};
const accountId = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const observationId = id<'Observation'>('dddddddd-0000-4000-8000-000000000001');

/**
 * @param report - Takes each event the session logs.
 * @returns A document on a newly created file in a mock host, with the host and session.
 */
async function setup(report: (event: FileEvent) => void = () => undefined) {
  const host = createMockHost();
  const session = createFileSession({
    registry: SHIPPED_REGISTRY,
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
  return {
    host,
    session,
    opened,
    document: createBudgetDocument(session, opened, () => context, []),
  };
}

/**
 * @param carriedModules - The modules the file holds that this app cannot read.
 * @returns A document on a file with one account, opened as the app does, and what it logs.
 */
async function openCarrying(carriedModules: CarriedModules) {
  const clock = fixedClock(localDate('2026-11-28'));
  const commands: readonly Command[] = [
    { kind: COMMAND_KIND.addAccount, id: accountId, name: 'Everyday', type: 'chequing' },
    {
      kind: COMMAND_KIND.addObservation,
      id: observationId,
      subject: accountId,
      date: localDate('2026-11-28'),
      value: money(100),
      source: 'entered',
    },
  ];
  const model = commands.reduce(
    (held, command) => {
      const applied = applyCommand(held, command, { ...context, carriedModules: {} });
      if (!applied.ok) {
        throw new Error(`Refused: ${applied.error.code}`);
      }
      return applied.value.model;
    },
    createBudget('Household 2027', clock, SHIPPED_REGISTRY, [NETWORTH_MODULE]),
  );
  const bytes = await encodeFolio(model, {
    registry: SHIPPED_REGISTRY,
    digest: webDigest,
    carriedModules,
  });
  const events: FileEvent[] = [];
  const session = createFileSession({
    registry: SHIPPED_REGISTRY,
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
  const document = createBudgetDocument(session, opened.value, () => context, []);
  return { document, events };
}

describe('BudgetDocument', () => {
  describe('deletingARecordACarriedModuleMentions', () => {
    it('isRefusedNamingTheModuleAndLogged', async () => {
      const cases = [
        {
          record: LOGGED_RECORD.account,
          command: { kind: COMMAND_KIND.deleteAccount, id: accountId },
        },
        {
          record: LOGGED_RECORD.observation,
          command: { kind: COMMAND_KIND.removeObservation, id: observationId },
        },
      ] as const;
      for (const { record, command } of cases) {
        const { document, events } = await openCarrying(carriedMentioning('garden', command.id));
        const before = events.length;
        const refused = document.dispatch(command);
        expect(!refused.ok && refused.error).toEqual({
          code: FAILURE.referencedByModule,
          modules: ['garden'],
        });
        expect(document.store.getState().dirty).toBe(false);
        expect(events.slice(before)).toEqual([
          { kind: FILE_EVENT_KIND.referenceRefused, record, id: command.id, module: 'garden' },
        ]);
      }
    });
  });

  describe('aCommandOfAModuleThatIsNotActive', () => {
    it('isRefusedAndLoggedOnceByItsModuleAndKindOnly', async () => {
      const category = id<'Category'>('cccccccc-0000-4000-8000-000000000001');
      const add = {
        kind: CATEGORY_COMMAND.addCategory,
        id: category,
        name: 'Secret plans',
        parentId: null,
      } as const;
      const enable = { kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE } as const;
      const off = await openCarrying({});
      const carried = await openCarrying(carriedMentioning(HOUSEHOLD_MODULE));
      for (const [{ document, events }, command] of [
        [off, add],
        [carried, add],
        [carried, enable],
      ] as const) {
        const before = events.length;
        expect(document.dispatch(command).ok).toBe(false);
        expect(events.slice(before)).toEqual([
          { kind: FILE_EVENT_KIND.commandRefused, module: HOUSEHOLD_MODULE, command: command.kind },
        ]);
      }
    });
  });

  describe('aModuleSwitchedOffAndOnAgain', () => {
    it('leavesAndRejoinsTheActiveModulesAndLogsEachSwitch', async () => {
      const { document, events } = await openCarrying({});
      const before = events.length;
      expect(document.activeModules()).toEqual([NETWORTH_MODULE]);
      document.dispatch({ kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE });
      expect(document.activeModules()).toContain(HOUSEHOLD_MODULE);
      document.dispatch({ kind: COMMAND_KIND.disableModule, module: HOUSEHOLD_MODULE });
      expect(document.activeModules()).toEqual([NETWORTH_MODULE]);
      expect(events.slice(before)).toEqual(
        [true, false].map((on) => ({
          kind: FILE_EVENT_KIND.moduleSwitched,
          module: HOUSEHOLD_MODULE,
          on,
        })),
      );
    });
  });

  describe('aCarriedModuleThatIsSwitchedOn', () => {
    it('isNotActive', async () => {
      const { document } = await openCarrying(carriedMentioning(NETWORTH_MODULE));
      expect(document.activeModules()).toEqual([]);
    });
  });

  describe('aRefusalAModuleLogs', () => {
    it('isReportedAndOneItDoesNotIsLeftOut', async () => {
      const events: FileEvent[] = [];
      const { session, opened } = await setup((event) => events.push(event));
      const event = {
        kind: FILE_EVENT_KIND.transferRefused,
        reason: TRANSFER_REFUSAL_REASON.monthLocked,
      } as const;
      const document = createBudgetDocument(session, opened, () => context, [
        () => null,
        (command) => (command.kind === COMMAND_KIND.updateAccount ? event : null),
      ]);
      const before = events.length;
      document.dispatch({ kind: COMMAND_KIND.deleteAccount, id: accountId });
      document.dispatch({
        kind: COMMAND_KIND.updateAccount,
        id: accountId,
        changes: { name: 'Main' },
      });
      expect(events.slice(before)).toEqual([event]);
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
