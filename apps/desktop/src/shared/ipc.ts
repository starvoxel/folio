// ------------------------------
// ipc.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The IPC channel names between the preload bridge and the main process, and the shape of a
 * handler's answer.
 */

import type { HostErrorCode } from '@folio/host-api';

/** The IPC channels between the preload bridge and the main process. Nothing else is handled. */
export const IPC_CHANNELS = {
  getInfo: 'folio:get-info',
  readSettings: 'folio:read-settings',
  writeSettings: 'folio:write-settings',
  showOpenDialog: 'folio:show-open-dialog',
  showSaveDialog: 'folio:show-save-dialog',
  readFile: 'folio:read-file',
  writeFileAtomic: 'folio:write-file-atomic',
  acquireLock: 'folio:acquire-lock',
  releaseLock: 'folio:release-lock',
  backUp: 'folio:back-up',
  latestBackup: 'folio:latest-backup',
  logFileEvent: 'folio:log-file-event',
  quit: 'folio:quit',
  setCloseGuard: 'folio:set-close-guard',
  closeRequested: 'folio:close-requested',
  menuCommand: 'folio:menu-command',
  filesDropped: 'folio:files-dropped',
  dropFiles: 'folio:drop-files',
  automationClickMenu: 'folio:automation-click-menu',
  automationDescribeMenu: 'folio:automation-describe-menu',
  automationCloseWindow: 'folio:automation-close-window',
} as const;

/** The answer of a main-process handler: a value, or a failure the bridge turns into a HostError. */
export type IpcResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | { readonly ok: false; readonly code: HostErrorCode; readonly message: string };
