// ------------------------------
// node-fs-ops.ts
//
// Author: Starvoxel AI Agent - 2026-11-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The real file system behind `FsOps`, retrying the transient errors Windows reports when another
 * program holds a file.
 */

import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';

import type { FsOps } from './fs-ops.js';
import { RENAME_RETRY_DELAYS_MS, retryOnCodes, TRANSIENT_FILE_ERRORS } from './retry.js';

/**
 * @param error - A thrown value.
 * @param code - A Node error code such as `ENOENT`.
 * @returns True when the error carries that code.
 */
function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === code;
}

/** Whether files carry POSIX permission bits; Node only emulates them on Windows. */
const HAS_MODES = process.platform !== 'win32';

/** The read, write and execute bits of a file's mode. */
const PERMISSION_BITS = 0o777;

/** The real file system. */
export const nodeFsOps: FsOps = {
  stat: async (path) => {
    try {
      const found = await stat(path);
      return {
        mtimeMs: found.mtimeMs,
        size: found.size,
        mode: HAS_MODES ? found.mode & PERMISSION_BITS : null,
      };
    } catch (error) {
      if (hasCode(error, 'ENOENT')) {
        return null;
      }
      throw error;
    }
  },
  readFile: async (path) => new Uint8Array(await readFile(path)),
  readText: async (path) => {
    try {
      return await readFile(path, 'utf8');
    } catch (error) {
      if (hasCode(error, 'ENOENT')) {
        return null;
      }
      throw error;
    }
  },
  writeFileSynced: async (path, bytes, mode) => {
    const handle = await open(path, 'w', mode ?? undefined);
    try {
      if (mode !== null) {
        // Creating the file dropped the umask's bits. A disk that refuses this keeps the file
        // stricter than asked, never more open, so the save goes on.
        await handle.chmod(mode).catch(() => undefined);
      }
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  createExclusive: async (path, text) => {
    try {
      const handle = await open(path, 'wx');
      try {
        await handle.writeFile(text, 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
      return true;
    } catch (error) {
      if (hasCode(error, 'EEXIST')) {
        return false;
      }
      throw error;
    }
  },
  // Windows refuses to replace a file that antivirus or a sync client is holding for a moment.
  rename: (from, to) =>
    retryOnCodes(
      () => rename(from, to),
      TRANSIENT_FILE_ERRORS,
      // Only Windows reports a briefly held file this way; elsewhere EPERM is a real refusal.
      process.platform === 'win32' ? RENAME_RETRY_DELAYS_MS : [],
      (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    ),
  remove: (path) => rm(path, { force: true }),
  syncDirectory: async (path) => {
    // Windows cannot open a folder for flushing; its rename is already durable enough for our use.
    if (process.platform === 'win32') {
      return;
    }
    const handle = await open(path, 'r');
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  makeDirectory: async (path) => {
    await mkdir(path, { recursive: true });
  },
  listDirectory: async (path) => {
    try {
      return await readdir(path);
    } catch (error) {
      if (hasCode(error, 'ENOENT')) {
        return [];
      }
      throw error;
    }
  },
};
