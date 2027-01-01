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
  HOST_ERROR_CODE,
  hostErrorCode,
  tagHostErrorMessage,
  type FileContents,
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
  type SaveDialogOptions,
  type Unsubscribe,
  type WriteResult,
} from './host-api.js';
export {
  CORE_EVENT_KIND,
  LOGGED_RECORD,
  OPEN_FAILURE_REASON,
  SAVE_REFUSAL_REASON,
  SAVE_TRIGGER,
  type CoreEvent,
  type LoggedRecord,
  type ModuleLog,
  type OpenFailureReason,
  type SaveRefusalReason,
  type SaveTrigger,
} from './core-events.js';
export {
  HOUSEHOLD_EVENT_KIND,
  PENDING_OUTCOME,
  PENDING_REFUSAL_REASON,
  RULE_SKIP_REASON,
  TRANSFER_REFUSAL_REASON,
  type HouseholdEvent,
  type PendingImportLog,
  type PendingOutcome,
  type PendingRefusalReason,
  type TransferMatchLog,
  type TransferRefusalReason,
} from './modules/household-events.js';
export { FILE_EVENT_KIND, checkFileEvent, type FileEvent } from './file-events.js';
export { isRecord, knownValue, type NameChecks, type Unknown } from './value-checks.js';
export { createHostFileStore, type FileStore } from './file-store.js';
export {
  createMockHost,
  type MockHost,
  type MockHostControls,
  type MockHostOptions,
} from './mock-host.js';
