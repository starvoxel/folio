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
  isRecord,
  checkFileEvent,
  type FileEvent,
  type FileFilter,
  type FileRef,
  type FileStamp,
  type LockOptions,
  type NameChecks,
  type OpenDialogOptions,
  type SaveDialogOptions,
  type Unknown,
} from '@folio/host-api';
import { COMMAND_KIND_PATTERN, MAX_MODULES, MODULE_NAME_PATTERN, parseId } from '@folio/core';

import { MAX_NAME_LENGTH, parseFileRef } from './file-ref.js';

/** The largest file the host will read, write or back up. A household's budget is a few MB (AD-1). */
export const MAX_FILE_BYTES = 256 * 1024 * 1024;

const MAX_TITLE_LENGTH = 200;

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

const NAME_CHECKS: NameChecks = {
  isId: (value): value is string => typeof value === 'string' && parseId(value).ok,
  isModuleName: (value): value is string =>
    typeof value === 'string' && MODULE_NAME_PATTERN.test(value),
  isCommandKind: (value): value is string =>
    typeof value === 'string' && COMMAND_KIND_PATTERN.test(value),
  maxModules: MAX_MODULES,
};

/**
 * Check a file event from the page against the closed list the log accepts.
 * @param value - Untrusted input.
 * @returns The event, or null when it is not one of the known events.
 */
export function parseFileEvent(value: unknown): FileEvent | null {
  return checkFileEvent(value, NAME_CHECKS);
}
