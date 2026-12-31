// ------------------------------
// fs-ops.ts
//
// Author: Starvoxel AI Agent - 2026-11-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The seam between the host's logic and the disk: `node-fs-ops.ts` implements it and `memory-fs.ts`
 * fakes it for tests.
 */

/** What the file system reports about a file. */
export interface FsStat {
  readonly mtimeMs: number;
  readonly size: number;
  /** The POSIX permission bits, or null where the system has none, as on Windows. */
  readonly mode: number | null;
}

/** The file-system calls the host needs, so the logic around them can be tested without a disk. */
export interface FsOps {
  /** The time, size and permissions, or null when the path does not exist. */
  stat(path: string): Promise<FsStat | null>;
  readFile(path: string): Promise<Uint8Array>;
  /** The text of a file, or null when it does not exist. */
  readText(path: string): Promise<string | null>;
  /** Create or truncate a file, write it, flush it and close it. A null `mode` means the default. */
  writeFileSynced(path: string, bytes: Uint8Array, mode: number | null): Promise<void>;
  /** Create a file only if it does not exist yet; false when it already does. */
  createExclusive(path: string, text: string): Promise<boolean>;
  /** Move a file over another, replacing it in one step. */
  rename(from: string, to: string): Promise<void>;
  /** Delete a file; a missing file is not an error. */
  remove(path: string): Promise<void>;
  /** Flush a folder's entries to disk where the operating system allows it. */
  syncDirectory(path: string): Promise<void>;
  makeDirectory(path: string): Promise<void>;
  /** The names in a folder; empty when it does not exist. */
  listDirectory(path: string): Promise<string[]>;
}
