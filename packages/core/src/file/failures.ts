// ------------------------------
// failures.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The reasons a file can fail to open, and the shape of a damaged line, so the app can tell the
 * person what went wrong.
 */

import type { ValidationIssue } from '../support/schema.js';
import type { PartKey } from './manifest.js';

/** Why a file could not be opened. */
export const DECODE_FAILURE_CODE = {
  notAZip: 'notAZip',
  manifestMissing: 'manifestMissing',
  manifestInvalid: 'manifestInvalid',
  newerFormat: 'newerFormat',
  partMissing: 'partMissing',
  checksumMismatch: 'checksumMismatch',
  schemaInvalid: 'schemaInvalid',
  migrationFailed: 'migrationFailed',
} as const;

/**
 * Why a file could not be opened. Every case names a part or a version at most, never a value
 * (AD-10), so a failure can be logged and shown as it is.
 */
export type DecodeFailure =
  | { readonly code: typeof DECODE_FAILURE_CODE.notAZip }
  | { readonly code: typeof DECODE_FAILURE_CODE.manifestMissing }
  | { readonly code: typeof DECODE_FAILURE_CODE.manifestInvalid }
  | { readonly code: typeof DECODE_FAILURE_CODE.newerFormat; readonly formatVersion: number }
  | { readonly code: typeof DECODE_FAILURE_CODE.partMissing; readonly part: PartKey }
  | { readonly code: typeof DECODE_FAILURE_CODE.checksumMismatch; readonly part: PartKey }
  | {
      readonly code: typeof DECODE_FAILURE_CODE.schemaInvalid;
      readonly part: PartKey;
      readonly issues: readonly ValidationIssue[];
    }
  | {
      readonly code: typeof DECODE_FAILURE_CODE.migrationFailed;
      /** `shared` for the container's own parts, otherwise the module's name. */
      readonly module: string;
      readonly fromVersion: number;
    };

/** A JSONL line that was dropped because it did not parse or did not fit its schema. */
export interface DamagedLine {
  readonly part: PartKey;
  /** Counted from 1. */
  readonly line: number;
}
