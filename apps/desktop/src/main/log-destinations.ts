// ------------------------------
// log-destinations.ts
//
// Author: Starvoxel AI Agent - 2026-11-22
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Decides which log lines go to the log file, standard error or both. */

import { combineWriters } from './logger.js';

/** What `createLogDestinations` needs. */
export interface LogDestinationOptions {
  /** Whether this is a packaged build. */
  readonly packaged: boolean;
  /** Whether the development-only unredacted output was asked for (`parseUnredacted`). */
  readonly unredacted: boolean;
  /** Writes one line to standard error. */
  readonly stderr: (line: string) => void;
  /** Makes the writer for a log file with the given name; called only when the file is needed. */
  readonly file: (fileName: string) => (line: string) => void;
}

/** Where the logger's lines go. */
export interface LogDestinations {
  /** The normal line: scrubbed and masked, safe to share. */
  readonly write: (line: string) => void;
  /** The unredacted line, present only in an unpackaged run that asked for it. */
  readonly writeUnredacted?: (line: string) => void;
}

/**
 * Decide which destinations get which lines. Normal lines go to `folio.log` and standard error.
 * Unredacted lines go to the terminal and `folio-unredacted.log`, only in an unpackaged run with
 * `unredacted` on; a packaged build never gets them.
 * @param options - The build kind, the switch and the destinations.
 * @returns The writer for normal lines and, when allowed, the writer for unredacted lines.
 */
export function createLogDestinations(options: LogDestinationOptions): LogDestinations {
  const write = combineWriters(options.stderr, options.file('folio.log'));
  if (options.packaged || !options.unredacted) {
    return { write };
  }
  return {
    write,
    writeUnredacted: combineWriters(options.stderr, options.file('folio-unredacted.log')),
  };
}
