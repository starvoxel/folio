// ------------------------------
// open-budget.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { COMMAND_KIND, fixedClock, id, localDate, HOUSEHOLD_MODULE } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { createMockHost, type FileRef } from '@folio/host-api';
import { describe, expect, it } from 'vitest';

import { createDocumentController, type DocumentController } from './document-controller.js';
import { createHostSession } from './host-session.js';
import { watchOpenBudget } from './open-budget.js';

const where: FileRef = { path: '/data/Plan.folio', name: 'Plan.folio' };
const addAccount = {
  kind: COMMAND_KIND.addAccount,
  id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
  name: 'Everyday',
  type: 'chequing',
  household: {},
} as const;

/**
 * @returns A controller with a budget open.
 */
async function openController(): Promise<DocumentController> {
  const host = createMockHost();
  const controller = createDocumentController(
    createHostSession(host, SHIPPED_REGISTRY, fixedClock(localDate('2026-12-18'))),
    SHIPPED_REGISTRY,
    [],
  );
  host.controls.queueSaveDialog(where);
  await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
  return controller;
}

describe('watchOpenBudget', () => {
  describe('noBudgetOpen', () => {
    it('returnsNull', () => {
      const controller = createDocumentController(
        createHostSession(createMockHost(), SHIPPED_REGISTRY, fixedClock(localDate('2026-12-18'))),
        SHIPPED_REGISTRY,
        [],
      );
      expect(watchOpenBudget(controller).getSnapshot()).toBeNull();
    });
  });

  describe('aBudgetThatOpensWhileWatched', () => {
    it('tellsTheListenerAndReturnsIt', async () => {
      const host = createMockHost();
      const controller = createDocumentController(
        createHostSession(host, SHIPPED_REGISTRY, fixedClock(localDate('2026-12-18'))),
        SHIPPED_REGISTRY,
        [],
      );
      const source = watchOpenBudget(controller);
      let calls = 0;
      source.subscribe(() => {
        calls += 1;
      });
      host.controls.queueSaveDialog(where);
      await controller.createBudget('Plan', [HOUSEHOLD_MODULE], []);
      expect(calls).toBeGreaterThan(0);
      expect(source.getSnapshot()?.document).toBe(controller.current);
    });
  });

  describe('anUnchangedBudget', () => {
    it('returnsTheSameSnapshot', async () => {
      const source = watchOpenBudget(await openController());
      expect(source.getSnapshot()).toBe(source.getSnapshot());
    });
  });

  describe('aCommandOnTheOpenBudget', () => {
    it('tellsTheListenerAndReturnsTheNewState', async () => {
      const controller = await openController();
      const source = watchOpenBudget(controller);
      let calls = 0;
      source.subscribe(() => {
        calls += 1;
      });
      controller.current?.dispatch(addAccount);
      expect(calls).toBe(1);
      expect(source.getSnapshot()?.state.model.accounts).toHaveLength(1);
    });
  });

  describe('aListenerThatStopped', () => {
    it('isNotTold', async () => {
      const controller = await openController();
      const source = watchOpenBudget(controller);
      let calls = 0;
      const stop = source.subscribe(() => {
        calls += 1;
      });
      stop();
      controller.current?.dispatch(addAccount);
      expect(calls).toBe(0);
    });
  });
});
