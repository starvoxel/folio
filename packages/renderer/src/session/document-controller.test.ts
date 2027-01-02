// ------------------------------
// document-controller.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  COMMAND_KIND,
  decodeFolio,
  fixedClock,
  id,
  localDate,
  HOUSEHOLD_MODULE,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { createMockHost, SAVE_TRIGGER, type FileRef, type HostApi } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import {
  createDocumentController,
  SETUP_FAILURE_KIND,
  type DocumentController,
} from './document-controller.js';
import { createHostSession } from './host-session.js';
import { CREATE_FAILURE_KIND, SAVE_FAILURE_KIND } from './file-session.js';
import { webDigest } from './web-digest.js';

const where: FileRef = { path: '/data/Plan.folio', name: 'Plan.folio' };
const accountId = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const addAccount = {
  kind: COMMAND_KIND.addAccount,
  id: accountId,
  name: 'Everyday',
  type: 'chequing',
  household: {},
} as const;

/**
 * @returns A controller on a mock host, and the host.
 */
function setup(): {
  readonly host: ReturnType<typeof createMockHost>;
  readonly controller: DocumentController;
} {
  const host = createMockHost();
  const controller = createDocumentController(
    createHostSession(host, SHIPPED_REGISTRY, fixedClock(localDate('2026-12-16'))),
    SHIPPED_REGISTRY,
    [],
  );
  return { host, controller };
}

/**
 * @param host - A mock host.
 * @returns The host with the save after the first write rejecting once, as a full disk would.
 */
function withFailingSave(host: HostApi): HostApi {
  let writes = 0;
  return {
    ...host,
    writeFileAtomic: (file, bytes, expected) => {
      writes += 1;
      return writes === 2
        ? Promise.reject(new Error('disk full'))
        : host.writeFileAtomic(file, bytes, expected);
    },
  };
}

describe('createBudget', () => {
  describe('aChosenLocation', () => {
    it('writesTheFileWithTheCommandsAppliedAndOpensIt', async () => {
      const { host, controller } = setup();
      host.controls.queueSaveDialog(where);
      const made = await controller.createBudget('Plan', [HOUSEHOLD_MODULE], [addAccount]);
      expect(made.ok && made.value.fileName).toBe('Plan.folio');
      expect(controller.current?.store.getState().dirty).toBe(false);
      const written = host.controls.fileBytes(where.path);
      expect(written).toBeDefined();
      const decoded = await decodeFolio(written ?? new Uint8Array(), {
        registry: SHIPPED_REGISTRY,
        digest: webDigest,
      });
      expect(decoded.ok && decoded.value.model.accounts.map((account) => account.name)).toEqual([
        'Everyday',
      ]);
    });
  });

  describe('aCancelledLocation', () => {
    it('failsWithTheCancelAndOpensNothing', async () => {
      const { controller } = setup();
      const made = await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
      expect(!made.ok && made.error).toEqual({
        kind: SETUP_FAILURE_KIND.create,
        failure: { kind: CREATE_FAILURE_KIND.cancelled },
      });
      expect(controller.current).toBeNull();
    });
  });
});

describe('retrySave', () => {
  describe('afterASaveThatFailed', () => {
    it('savesTheSameFileWithoutAskingForALocationAgain', async () => {
      const host = createMockHost();
      const controller = createDocumentController(
        createHostSession(
          withFailingSave(host),
          SHIPPED_REGISTRY,
          fixedClock(localDate('2026-12-16')),
        ),
        SHIPPED_REGISTRY,
        [],
      );
      host.controls.queueSaveDialog(where);
      const first = await controller.createBudget('Plan', [HOUSEHOLD_MODULE], [addAccount]);
      expect(!first.ok && first.error.kind).toBe(SETUP_FAILURE_KIND.save);
      const second = await controller.retrySave();
      expect(second.ok && second.value.fileName).toBe('Plan.folio');
      expect(controller.current?.store.getState().dirty).toBe(false);
    });
  });

  describe('withNothingUnsaved', () => {
    it('failsBecauseThereIsNoFile', async () => {
      const { controller } = setup();
      const result = await controller.retrySave();
      expect(!result.ok && result.error).toEqual({
        kind: SETUP_FAILURE_KIND.save,
        failure: { kind: SAVE_FAILURE_KIND.noFile },
      });
    });
  });
});

describe('subscribe', () => {
  describe('aBudgetThatOpens', () => {
    it('tellsTheListener', async () => {
      const { host, controller } = setup();
      let calls = 0;
      controller.subscribe(() => {
        calls += 1;
      });
      host.controls.queueSaveDialog(where);
      await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
      expect(calls).toBe(1);
    });
  });

  describe('aListenerThatStopped', () => {
    it('isNotTold', async () => {
      const { host, controller } = setup();
      let calls = 0;
      const stop = controller.subscribe(() => {
        calls += 1;
      });
      stop();
      host.controls.queueSaveDialog(where);
      await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
      expect(calls).toBe(0);
    });
  });
});

describe('requestSave', () => {
  describe('noBudgetOpen', () => {
    it('answersNull', async () => {
      expect(await setup().controller.requestSave(SAVE_TRIGGER.manual)).toBeNull();
    });
  });

  describe('anEditedBudget', () => {
    it('savesItAtOnceForAManualSave', async () => {
      const { host, controller } = setup();
      host.controls.queueSaveDialog(where);
      await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
      controller.current?.dispatch(addAccount);
      expect(await controller.requestSave(SAVE_TRIGGER.manual)).toEqual({ ok: true, value: null });
      expect(controller.current?.store.getState().dirty).toBe(false);
    });
  });
});

describe('close', () => {
  describe('anEditedBudget', () => {
    it('dropsTheChangesAndReleasesTheLock', async () => {
      const { host, controller } = setup();
      host.controls.queueSaveDialog(where);
      await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
      const saved = host.controls.fileBytes(where.path);
      controller.current?.dispatch(addAccount);
      let calls = 0;
      controller.subscribe(() => {
        calls += 1;
      });
      await controller.close();
      expect(controller.current).toBeNull();
      expect(calls).toBe(1);
      expect(host.controls.heldLocks).toEqual([]);
      expect(host.controls.fileBytes(where.path)).toEqual(saved);
    });
  });

  describe('duringASave', () => {
    it('waitsForTheSaveBeforeLettingGoOfTheLock', async () => {
      const { host, controller } = setup();
      host.controls.queueSaveDialog(where);
      await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
      controller.current?.dispatch(addAccount);
      const saving = controller.requestSave(SAVE_TRIGGER.manual);
      await controller.close();
      expect(await saving).toEqual({ ok: true, value: null });
      const decoded = await decodeFolio(host.controls.fileBytes(where.path) ?? new Uint8Array(), {
        registry: SHIPPED_REGISTRY,
        digest: webDigest,
      });
      expect(decoded.ok && decoded.value.model.accounts).toHaveLength(1);
      expect(host.controls.heldLocks).toEqual([]);
    });
  });
});
