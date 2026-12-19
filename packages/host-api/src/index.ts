// ------------------------------
// index.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The public entry point of `host-api`: the host interface, file store and mock. */

export {
  FORM_FACTORS,
  HostError,
  FILE_EVENT_KIND,
  LOGGED_RECORD,
  HOST_ERROR_CODE,
  hostErrorCode,
  OPEN_FAILURE_REASON,
  OPEN_FAILURE_REASONS,
  SAVE_REFUSAL_REASON,
  SAVE_REFUSAL_REASONS,
  SAVE_TRIGGER,
  SAVE_TRIGGERS,
  tagHostErrorMessage,
  type FileContents,
  type FileEvent,
  type ModuleLog,
  type FileFilter,
  type FileRef,
  type FileStamp,
  type FormFactor,
  type HostApi,
  type HostErrorCode,
  type HostInfo,
  type InputStyle,
  type LockOptions,
  type LockResult,
  type MenuCommand,
  type OpenDialogOptions,
  type OpenFailureReason,
  type SaveDialogOptions,
  type SaveRefusalReason,
  type SaveTrigger,
  type Unsubscribe,
  type WriteResult,
} from './host-api.js';
export { createHostFileStore, type FileStore } from './file-store.js';
export {
  createMockHost,
  type MockHost,
  type MockHostControls,
  type MockHostOptions,
} from './mock-host.js';
