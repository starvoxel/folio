// ------------------------------
// host-session.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Builds the file session for a host from its file store, save dialog and log, encoding saves in
 * a worker where the page can start one.
 */

import { systemClock, type Clock, type ModuleRegistry } from '@folio/core';
import { createHostFileStore, type HostApi } from '@folio/host-api';

import { createFileSession, type FileSession } from './file-session.js';
import { inlineEncoder, workerEncoder, type SaveEncoder } from './save-encoder.js';
import { webDigest } from './web-digest.js';

/**
 * Start the save worker, when the page can run one (the test page cannot).
 * @param registry - The modules the app registers; the worker has its own copy.
 * @returns An encoder that uses it, or one that encodes on the page's thread.
 */
function startSaveWorker(registry: ModuleRegistry): SaveEncoder {
  if (typeof Worker === 'undefined') {
    return inlineEncoder(webDigest, registry);
  }
  return workerEncoder(
    new Worker(new URL('./save-worker.ts', import.meta.url), { type: 'module' }),
    inlineEncoder(webDigest, registry),
  );
}

/**
 * Make the file session for a host: its file store, the save dialog and the log.
 * @param host - The host the renderer runs on.
 * @param registry - The modules the app registers.
 * @param clock - The clock; the system clock unless a test passes its own.
 * @returns A session with no file open.
 */
export async function createHostSession(
  host: HostApi,
  registry: ModuleRegistry,
  clock: Clock = systemClock(),
): Promise<FileSession> {
  const info = await host.getInfo();
  return createFileSession({
    store: createHostFileStore(host),
    digest: webDigest,
    registry,
    clock,
    appVersion: info.appVersion,
    chooseSaveLocation: (suggestedName) =>
      host.showSaveDialog({
        title: 'Create a budget file',
        suggestedName,
        filters: [{ name: 'Folio budget', extensions: ['folio'] }],
      }),
    report: (event) => {
      host.logFileEvent(event).catch(() => undefined);
    },
    encode: startSaveWorker(registry),
  });
}
