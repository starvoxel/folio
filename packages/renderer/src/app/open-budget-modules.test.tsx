// ------------------------------
// open-budget-modules.test.tsx
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { COMMAND_KIND, fixedClock, HOUSEHOLD_MODULE, localDate } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { createMockHost } from '@folio/host-api';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { useActiveModules } from '../module-host/active-modules.js';
import { startUiModules } from '../module-host/ui-module-host.js';
import {
  createDocumentController,
  type DocumentController,
} from '../session/document-controller.js';
import { createHostSession } from '../session/host-session.js';
import { AppServicesProvider } from './app-services.js';
import { createAppStore } from './app-state.js';
import { OpenBudgetModules } from './open-budget-modules.js';

const clock = fixedClock(localDate('2026-12-24'));
const DIALOG = 'garden-dialog';

/** What a render gives the test. */
interface Rendered {
  readonly documents: DocumentController;
  /** What the module did, in order. */
  readonly calls: readonly string[];
}

/** @returns The dialogs of the active modules, as the app shows them. */
function Dialogs(): ReactElement {
  return (
    <>
      {useActiveModules().dialogs.map(({ key, component: Dialog }) => (
        <Dialog key={key} />
      ))}
    </>
  );
}

/** @returns The app's modules around one invented module, which a test needs no screen for. */
function show(): Rendered {
  const calls: string[] = [];
  const registry = startUiModules([
    {
      name: HOUSEHOLD_MODULE,
      label: 'Garden',
      register: (host) => {
        host.addDialog(() => <p data-testid={DIALOG} />);
        host.whenActive((document) => {
          calls.push(`started with ${String(document.store.getState().model.accounts.length)}`);
          return () => {
            calls.push('stopped');
          };
        });
      },
    },
  ]);
  const host = createMockHost();
  host.controls.queueSaveDialog({ path: '/data/Plan.folio', name: 'Plan.folio' });
  const documents = createDocumentController(
    createHostSession(host, SHIPPED_REGISTRY, clock),
    SHIPPED_REGISTRY,
    [],
  );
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
      <OpenBudgetModules registry={registry}>
        <Dialogs />
      </OpenBudgetModules>
    </AppServicesProvider>,
  );
  return { documents, calls };
}

afterEach(cleanup);

describe('OpenBudgetModules', () => {
  describe('noBudgetOpen', () => {
    it('showsTheModuleAndStartsNothing', () => {
      const { calls } = show();
      expect(screen.getByTestId(DIALOG)).toBeDefined();
      expect(calls).toEqual([]);
    });
  });

  describe('theModuleSwitchedOffAndOnAgain', () => {
    it('takesItAwayAndStopsItThenBringsItBack', async () => {
      const { documents, calls } = show();
      await act(() => documents.createBudget('Plan', [HOUSEHOLD_MODULE], []));
      expect(calls).toEqual(['started with 0']);
      act(() => {
        documents.current?.dispatch({ kind: COMMAND_KIND.disableModule, module: HOUSEHOLD_MODULE });
      });
      expect(screen.queryByTestId(DIALOG)).toBeNull();
      expect(calls).toEqual(['started with 0', 'stopped']);
      act(() => {
        documents.current?.dispatch({ kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE });
      });
      expect(screen.getByTestId(DIALOG)).toBeDefined();
      expect(calls).toEqual(['started with 0', 'stopped', 'started with 0']);
    });
  });

  describe('theBudgetClosed', () => {
    it('stopsTheModule', async () => {
      const { documents, calls } = show();
      await act(() => documents.createBudget('Plan', [HOUSEHOLD_MODULE], []));
      await act(() => documents.close());
      expect(calls).toEqual(['started with 0', 'stopped']);
    });
  });
});
