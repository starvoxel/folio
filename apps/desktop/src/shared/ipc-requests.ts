// ------------------------------
// ipc-requests.ts
//
// Author: Starvoxel AI Agent - 2026-11-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Checks the shape of every request the page sends to the main process, so a malformed one is
 * refused before a handler runs.
 */

import {
  FILE_EVENT_KIND,
  LOGGED_RECORD,
  OPEN_FAILURE_REASON,
  SAVE_REFUSAL_REASON,
  SAVE_TRIGGER,
  PENDING_OUTCOME,
  PENDING_REFUSAL_REASON,
  RULE_SKIP_REASON,
  TRANSFER_REFUSAL_REASON,
  type FileEvent,
  type FileFilter,
  type FileRef,
  type FileStamp,
  type LockOptions,
  type ModuleLog,
  type OpenDialogOptions,
  type SaveDialogOptions,
} from '@folio/host-api';
import { COMMAND_KIND_PATTERN, MAX_MODULES, MODULE_NAME_PATTERN, parseId } from '@folio/core';

/** The largest file the host will read, write or back up. A household's budget is a few MB (AD-1). */
export const MAX_FILE_BYTES = 256 * 1024 * 1024;

const MAX_PATH_LENGTH = 4096;
const MAX_NAME_LENGTH = 255;
const MAX_TITLE_LENGTH = 200;

type Unknown = Record<string, unknown>;

const isRecord = (value: unknown): value is Unknown =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Check a file reference from the page. Only its shape is checked here; whether the person chose
 * the path is the main process's separate check.
 * @param value - Untrusted input.
 * @returns The reference, or null when it is malformed.
 */
export function parseFileRef(value: unknown): FileRef | null {
  if (!isRecord(value)) {
    return null;
  }
  const { path, name } = value;
  if (
    typeof path !== 'string' ||
    path.length === 0 ||
    path.length > MAX_PATH_LENGTH ||
    path.includes('\0') ||
    typeof name !== 'string' ||
    name.length > MAX_NAME_LENGTH
  ) {
    return null;
  }
  return { path, name };
}

/**
 * Check a file stamp from the page.
 * @param value - Untrusted input.
 * @returns The stamp, or null when it is malformed.
 */
export function parseStamp(value: unknown): FileStamp | null {
  if (!isRecord(value)) {
    return null;
  }
  const { modifiedMs, sizeBytes } = value;
  return Number.isFinite(modifiedMs) &&
    Number.isSafeInteger(sizeBytes) &&
    (sizeBytes as number) >= 0
    ? { modifiedMs: modifiedMs as number, sizeBytes: sizeBytes as number }
    : null;
}

/**
 * @param known - A constant object whose values are the allowed strings.
 * @param value - Untrusted input.
 * @returns The matching value of the constant, or undefined when there is none.
 */
export function knownValue<T extends string>(
  known: Readonly<Record<string, T>>,
  value: unknown,
): T | undefined {
  return Object.values(known).find((candidate) => candidate === value);
}

/**
 * Check file contents from the page. Electron delivers a typed array across the bridge.
 * @param value - Untrusted input.
 * @returns The bytes, or null when they are not bytes or are too many.
 */
function parseBytes(value: unknown): Uint8Array | null {
  return value instanceof Uint8Array && value.byteLength <= MAX_FILE_BYTES ? value : null;
}

/** A checked request to replace a file. */
export interface WriteRequest {
  readonly file: FileRef;
  readonly bytes: Uint8Array;
  readonly expected: FileStamp | null;
}

/**
 * Check a request to replace a file.
 * @param value - Untrusted input: `{ file, bytes, expected }`.
 * @returns The request, or null when any part is malformed.
 */
export function parseWriteRequest(value: unknown): WriteRequest | null {
  if (!isRecord(value)) {
    return null;
  }
  const file = parseFileRef(value['file']);
  const bytes = parseBytes(value['bytes']);
  const expected = value['expected'] === null ? null : parseStamp(value['expected']);
  return file === null || bytes === null || (expected === null && value['expected'] !== null)
    ? null
    : { file, bytes, expected };
}

/** A checked request to take a lock. */
export interface LockRequest {
  readonly file: FileRef;
  readonly options: LockOptions;
}

/**
 * Check a request to take a lock.
 * @param value - Untrusted input: `{ file, options? }`.
 * @returns The request, or null when malformed.
 */
export function parseLockRequest(value: unknown): LockRequest | null {
  if (!isRecord(value)) {
    return null;
  }
  const file = parseFileRef(value['file']);
  const options = value['options'];
  if (file === null) {
    return null;
  }
  if (options === undefined || options === null) {
    return { file, options: {} };
  }
  if (
    !isRecord(options) ||
    (options['takeOverStale'] !== undefined && typeof options['takeOverStale'] !== 'boolean')
  ) {
    return null;
  }
  return { file, options: options['takeOverStale'] === true ? { takeOverStale: true } : {} };
}

/** A checked request to back up bytes. */
export interface BackUpRequest {
  readonly file: FileRef;
  readonly bytes: Uint8Array;
}

/**
 * Check a request to back up a file's bytes.
 * @param value - Untrusted input: `{ file, bytes }`.
 * @returns The request, or null when malformed.
 */
export function parseBackUpRequest(value: unknown): BackUpRequest | null {
  if (!isRecord(value)) {
    return null;
  }
  const file = parseFileRef(value['file']);
  const bytes = parseBytes(value['bytes']);
  return file === null || bytes === null ? null : { file, bytes };
}

/**
 * Check dialog filters.
 * @param value - Untrusted input, or undefined.
 * @returns The filters (empty when none were given), or null when malformed.
 */
function parseFilters(value: unknown): readonly FileFilter[] | null {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.length > 10) {
    return null;
  }
  const filters: FileFilter[] = [];
  for (const entry of value as unknown[]) {
    if (!isRecord(entry) || typeof entry['name'] !== 'string' || entry['name'].length > 100) {
      return null;
    }
    const extensions = entry['extensions'];
    if (
      !Array.isArray(extensions) ||
      extensions.length > 20 ||
      !(extensions as unknown[]).every(
        (extension) => typeof extension === 'string' && /^[A-Za-z0-9]{1,16}$/u.test(extension),
      )
    ) {
      return null;
    }
    filters.push({ name: entry['name'], extensions: extensions as string[] });
  }
  return filters;
}

/** The options every native file dialog takes. */
type CommonDialogOptions = Pick<OpenDialogOptions & SaveDialogOptions, 'title' | 'filters'>;

/** The names of those options. */
const COMMON_DIALOG_OPTIONS = ['title', 'filters'] as const;

/**
 * Read a dialog's options as a record. A missing argument means no options.
 * @param value - Untrusted input.
 * @param ownNames - The options only this dialog takes, besides the common ones.
 * @returns The record, or null when it is not one or gives an option the dialog does not take.
 */
function dialogOptionsRecord(value: unknown, ownNames: readonly string[]): Unknown | null {
  const options = value ?? {};
  if (!isRecord(options)) {
    return null;
  }
  const names: readonly string[] = [...COMMON_DIALOG_OPTIONS, ...ownNames];
  return Object.keys(options).every((name) => options[name] === undefined || names.includes(name))
    ? options
    : null;
}

/**
 * Check the options every native file dialog takes.
 * @param options - Untrusted options.
 * @returns The title and filters that were given, or null when malformed.
 */
function parseCommonDialogOptions(options: Unknown): CommonDialogOptions | null {
  const { title } = options;
  const filters = parseFilters(options['filters']);
  if (filters === null || (title !== undefined && typeof title !== 'string')) {
    return null;
  }
  if (title !== undefined && title.length > MAX_TITLE_LENGTH) {
    return null;
  }
  return {
    ...(title === undefined ? {} : { title }),
    ...(filters.length > 0 ? { filters } : {}),
  };
}

/**
 * Check the options of the native open dialog.
 * @param value - Untrusted input.
 * @returns Clean options, or null when malformed.
 */
export function parseOpenDialogOptions(value: unknown): OpenDialogOptions | null {
  const options = dialogOptionsRecord(value, ['multiple']);
  const common = options === null ? null : parseCommonDialogOptions(options);
  const multiple = options?.['multiple'];
  if (common === null || (multiple !== undefined && typeof multiple !== 'boolean')) {
    return null;
  }
  return { ...common, ...(multiple === undefined ? {} : { multiple }) };
}

/**
 * Check the options of the native save dialog.
 * @param value - Untrusted input.
 * @returns Clean options, or null when malformed. A suggested name loses any folder part.
 */
export function parseSaveDialogOptions(value: unknown): SaveDialogOptions | null {
  const options = dialogOptionsRecord(value, ['suggestedName']);
  const common = options === null ? null : parseCommonDialogOptions(options);
  const suggestedName = options?.['suggestedName'];
  if (common === null || (suggestedName !== undefined && typeof suggestedName !== 'string')) {
    return null;
  }
  const justTheName = suggestedName?.split(/[\\/]/u).at(-1) ?? '';
  return justTheName.length > 0 && justTheName.length <= MAX_NAME_LENGTH
    ? { ...common, suggestedName: justTheName }
    : common;
}

/**
 * Check the labels that name a menu item, for the automation command.
 * @param value - Untrusted input: an array of one to four labels.
 * @returns The labels, or null when malformed.
 */
export function parseMenuPath(value: unknown): readonly string[] | null {
  return Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= 4 &&
    (value as unknown[]).every(
      (label) => typeof label === 'string' && label.length > 0 && label.length <= 100,
    )
    ? (value as string[])
    : null;
}

/**
 * @param value - Untrusted input.
 * @returns A module's name and version when the name is a module name and the version a positive
 * integer, so a log line can carry it; otherwise null.
 */
function parseModuleLog(value: unknown): ModuleLog | null {
  if (!isRecord(value)) {
    return null;
  }
  const { name, version } = value;
  return typeof name === 'string' &&
    MODULE_NAME_PATTERN.test(name) &&
    typeof version === 'number' &&
    Number.isSafeInteger(version) &&
    version >= 1
    ? { name, version }
    : null;
}

/**
 * @param value - Untrusted input.
 * @returns The list of modules, or null when it is not a short list of valid ones.
 */
function parseModuleLogs(value: unknown): readonly ModuleLog[] | null {
  if (!Array.isArray(value) || value.length > MAX_MODULES) {
    return null;
  }
  const modules = value.map(parseModuleLog);
  return modules.every((module) => module !== null) ? modules : null;
}

/**
 * @param value - Untrusted input.
 * @returns True for a whole number from zero.
 */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Check a file event from the page against the closed list the log accepts.
 * @param value - Untrusted input.
 * @returns The event, or null when it is not one of the known events.
 */
export function parseFileEvent(value: unknown): FileEvent | null {
  if (!isRecord(value)) {
    return null;
  }
  switch (value['kind']) {
    case FILE_EVENT_KIND.created:
      return { kind: FILE_EVENT_KIND.created };
    case FILE_EVENT_KIND.opened: {
      const { damagedLines, fromBackup } = value;
      const modules = parseModuleLogs(value['modules']);
      return isCount(damagedLines) && typeof fromBackup === 'boolean' && modules !== null
        ? { kind: FILE_EVENT_KIND.opened, damagedLines, fromBackup, modules }
        : null;
    }
    case FILE_EVENT_KIND.referenceRefused: {
      const { id, module } = value;
      const record = knownValue(LOGGED_RECORD, value['record']);
      return record !== undefined &&
        typeof id === 'string' &&
        parseId(id).ok &&
        typeof module === 'string' &&
        MODULE_NAME_PATTERN.test(module)
        ? { kind: FILE_EVENT_KIND.referenceRefused, record, id, module }
        : null;
    }
    case FILE_EVENT_KIND.moduleSwitched: {
      const { module, on } = value;
      return typeof module === 'string' &&
        MODULE_NAME_PATTERN.test(module) &&
        typeof on === 'boolean'
        ? { kind: FILE_EVENT_KIND.moduleSwitched, module, on }
        : null;
    }
    case FILE_EVENT_KIND.commandRefused: {
      const { module, command } = value;
      return typeof module === 'string' &&
        MODULE_NAME_PATTERN.test(module) &&
        typeof command === 'string' &&
        COMMAND_KIND_PATTERN.test(command)
        ? { kind: FILE_EVENT_KIND.commandRefused, module, command }
        : null;
    }
    case FILE_EVENT_KIND.moduleCarried: {
      const module = parseModuleLog(value);
      return module === null ? null : { kind: FILE_EVENT_KIND.moduleCarried, ...module };
    }
    case FILE_EVENT_KIND.openFailed: {
      const reason = knownValue(OPEN_FAILURE_REASON, value['reason']);
      return reason === undefined ? null : { kind: FILE_EVENT_KIND.openFailed, reason };
    }
    case FILE_EVENT_KIND.saved: {
      const trigger = knownValue(SAVE_TRIGGER, value['trigger']);
      return trigger === undefined ? null : { kind: FILE_EVENT_KIND.saved, trigger };
    }
    case FILE_EVENT_KIND.saveRefused: {
      const trigger = knownValue(SAVE_TRIGGER, value['trigger']);
      const reason = knownValue(SAVE_REFUSAL_REASON, value['reason']);
      return trigger === undefined || reason === undefined
        ? null
        : { kind: FILE_EVENT_KIND.saveRefused, trigger, reason };
    }
    case FILE_EVENT_KIND.transfersMatched: {
      const { suggested, locked, milliseconds } = value;
      return isCount(suggested) && isCount(locked) && isCount(milliseconds)
        ? { kind: FILE_EVENT_KIND.transfersMatched, suggested, locked, milliseconds }
        : null;
    }
    case FILE_EVENT_KIND.transferMatchFailed:
      return { kind: FILE_EVENT_KIND.transferMatchFailed };
    case FILE_EVENT_KIND.transferRefused: {
      const reason = knownValue(TRANSFER_REFUSAL_REASON, value['reason']);
      return reason === undefined ? null : { kind: FILE_EVENT_KIND.transferRefused, reason };
    }
    case FILE_EVENT_KIND.rulesRun: {
      const { rows, categorized, milliseconds } = value;
      return isCount(rows) && isCount(categorized) && isCount(milliseconds)
        ? { kind: FILE_EVENT_KIND.rulesRun, rows, categorized, milliseconds }
        : null;
    }
    case FILE_EVENT_KIND.rulesRunFailed:
      return { kind: FILE_EVENT_KIND.rulesRunFailed };
    case FILE_EVENT_KIND.ruleSkipped: {
      const { id } = value;
      const reason = knownValue(RULE_SKIP_REASON, value['reason']);
      return typeof id === 'string' && parseId(id).ok && reason !== undefined
        ? { kind: FILE_EVENT_KIND.ruleSkipped, id, reason }
        : null;
    }
    case FILE_EVENT_KIND.pendingImported: {
      const { added, replaced, cleared, leftOut } = value;
      return isCount(added) && isCount(replaced) && isCount(cleared) && isCount(leftOut)
        ? { kind: FILE_EVENT_KIND.pendingImported, added, replaced, cleared, leftOut }
        : null;
    }
    case FILE_EVENT_KIND.pendingSettled: {
      const outcome = knownValue(PENDING_OUTCOME, value['outcome']);
      return outcome === undefined ? null : { kind: FILE_EVENT_KIND.pendingSettled, outcome };
    }
    case FILE_EVENT_KIND.pendingRefused: {
      const reason = knownValue(PENDING_REFUSAL_REASON, value['reason']);
      return reason === undefined ? null : { kind: FILE_EVENT_KIND.pendingRefused, reason };
    }
    default:
      return null;
  }
}
