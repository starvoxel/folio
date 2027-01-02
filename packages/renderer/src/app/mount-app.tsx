// ------------------------------
// mount-app.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Draws the app into a container for a given host: the entry the desktop app and the test pages
 * call.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { systemClock, type Clock } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import type { HostApi } from '@folio/host-api';

import { App } from './app.js';
import { AppServicesProvider } from './app-services.js';
import { createAppStore, saveTimingMs } from './app-state.js';
import { installAutomation } from './automation.js';
import { readCspNonce } from './csp-nonce.js';
import { createDocumentController } from '../session/document-controller.js';
import { createHostSession } from '../session/host-session.js';
import { UI_REGISTRY } from '../ui-startup.js';

/** Options of `mountApp`. */
export interface MountOptions {
  /** The clock; the system clock when omitted. Tests pass a fixed one. */
  readonly clock?: Clock;
}

/** A mounted app. */
export interface MountedApp {
  /** Remove the app from the page. */
  unmount(): void;
}

/**
 * Draw the app into a container, using a host for everything the operating system provides.
 * The desktop entry passes the preload bridge, tests and the browser build pass a mock.
 * @param host - The host.
 * @param container - Where to draw.
 * @param options - The clock.
 * @returns A handle to remove the app.
 */
export async function mountApp(
  host: HostApi,
  container: HTMLElement,
  options: MountOptions = {},
): Promise<MountedApp> {
  const info = await host.getInfo();
  const clock = options.clock ?? systemClock();
  const store = createAppStore(clock);
  const documents = createDocumentController(
    createHostSession(host, SHIPPED_REGISTRY, clock),
    SHIPPED_REGISTRY,
    UI_REGISTRY.refusalEvents,
    {
      nowMs: () => clock.nowEpochMs(),
      timing: () => saveTimingMs(store.getState().saveTiming),
    },
  );
  if (info.automation) {
    installAutomation(window, store, documents, UI_REGISTRY);
  }
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <AppServicesProvider
        services={{
          host,
          store,
          cspNonce: readCspNonce(container.ownerDocument),
          formFactor: info.formFactor,
          input: info.input,
          clock,
          ids: () => crypto.randomUUID(),
          documents,
        }}
      >
        <App modules={UI_REGISTRY} />
      </AppServicesProvider>
    </StrictMode>,
  );
  return {
    unmount: () => {
      root.unmount();
    },
  };
}
