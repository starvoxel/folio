// ------------------------------
// file-ref.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Checks a file reference on both sides of the bridge. It imports nothing from the core, because
 * the sandboxed preload can load nothing but Electron and its own bundle.
 */

import { isRecord, type FileRef } from '@folio/host-api';

const MAX_PATH_LENGTH = 4096;
/** The longest file name accepted. */
export const MAX_NAME_LENGTH = 255;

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
