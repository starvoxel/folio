// ------------------------------
// transactions-page.test.tsx
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { fixedClock, HOUSEHOLD_MODULE, localDate } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { createMockHost } from '@folio/host-api';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AppServicesProvider } from '../../app/app-services.js';
import { createAppStore } from '../../app/app-state.js';
import { ModulesProvider } from '../../module-host/active-modules.js';
import { createDocumentController } from '../../session/document-controller.js';
import { createHostSession } from '../../session/host-session.js';
import { UI_REGISTRY } from '../../ui-startup.js';
import { TransactionsPage } from './transactions-page.js';
import { TRANSFERS_TEXT } from './transfers/transfers-messages.js';

const clock = fixedClock(localDate('2026-12-24'));

/**
 * Show the page over a budget that has Household switched on.
 * @param active - The modules active in it; a carried one is on but not active.
 */
async function showPage(active: readonly string[]): Promise<void> {
  const host = createMockHost();
  host.controls.queueSaveDialog({ path: '/data/Plan.folio', name: 'Plan.folio' });
  const documents = createDocumentController(
    createHostSession(host, SHIPPED_REGISTRY, clock),
    SHIPPED_REGISTRY,
    [],
  );
  await documents.createBudget('Plan', [HOUSEHOLD_MODULE], []);
  render(
    <AppServicesProvider
      services={{
        host,
        store: createAppStore(clock),
        cspNonce: undefined,
        formFactor: 'desktop',
        input: { pointer: 'fine', hover: true },
        clock,
        ids: () => 'aaaaaaaa-0000-4000-8000-000000000001',
        documents,
      }}
    >
      <ModulesProvider registry={UI_REGISTRY} active={active}>
        <TransactionsPage />
      </ModulesProvider>
    </AppServicesProvider>,
  );
}

afterEach(cleanup);

describe('TransactionsPage', () => {
  describe('householdActive', () => {
    it('opensTheTransfers', async () => {
      await showPage([HOUSEHOLD_MODULE]);
      expect(screen.queryByText(TRANSFERS_TEXT.noHousehold)).toBeNull();
    });
  });

  describe('householdOnButCarried', () => {
    it('saysWhyThereAreNoTransfersInsteadOfSearchingForThem', async () => {
      await showPage([]);
      expect(screen.getByText(TRANSFERS_TEXT.noHousehold)).toBeDefined();
    });
  });
});
