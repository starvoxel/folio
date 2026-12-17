// ------------------------------
// document-controller.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { COMMAND_KIND, decodeFolio, fixedClock, id, localDate, MODULE } from '@folio/core';
import { createMockHost, type FileRef } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import {
  createDocumentController,
  SETUP_FAILURE_KIND,
  type DocumentController,
} from './document-controller.js';
import { createHostSession } from './host-session.js';
import { CREATE_FAILURE_KIND } from './file-session.js';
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
    createHostSession(host, fixedClock(localDate('2026-12-16'))),
  );
  return { host, controller };
}

describe('createBudget', () => {
  describe('aChosenLocation', () => {
    it('writesTheFileWithTheCommandsAppliedAndOpensIt', async () => {
      const { host, controller } = setup();
      host.controls.queueSaveDialog(where);
      const made = await controller.createBudget('Plan', [MODULE.household], [addAccount]);
      expect(made.ok && made.value.fileName).toBe('Plan.folio');
      expect(controller.current?.store.getState().dirty).toBe(false);
      const written = host.controls.fileBytes(where.path);
      expect(written).toBeDefined();
      const decoded = await decodeFolio(written ?? new Uint8Array(), { digest: webDigest });
      expect(decoded.ok && decoded.value.model.accounts.map((account) => account.name)).toEqual([
        'Everyday',
      ]);
    });
  });

  describe('aCancelledLocation', () => {
    it('failsWithTheCancelAndOpensNothing', async () => {
      const { controller } = setup();
      const made = await controller.createBudget('Plan', [MODULE.household], []);
      expect(!made.ok && made.error).toEqual({
        kind: SETUP_FAILURE_KIND.create,
        failure: { kind: CREATE_FAILURE_KIND.cancelled },
      });
      expect(controller.current).toBeNull();
    });
  });
});
