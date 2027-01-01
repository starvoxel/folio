// ------------------------------
// manifest.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The manifest at the root of a `.folio` file: format version, module list and the name patterns and
 * limits it must meet.
 */

import { z } from 'zod';

/** The format version this code writes and reads without a migration. */
export const FORMAT_VERSION = 1;

/** The module that owns the always-on parts; it is versioned by `formatVersion` and never listed in `modules`. */
export const SHARED_MODULE = 'shared';

/** A module name becomes part of a path inside the zip, so it is matched before anything uses it. */
export const MODULE_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/u;

/** A part name, matched for the same reason. */
export const PART_NAME_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u;

/** Which part: two modules may both have a part of one name, so neither field is enough alone. */
export interface PartId {
  readonly module: string;
  readonly name: string;
}

/** A part's module and name as one key; neither may hold a slash, so no two parts share one. */
export type PartKey = `${string}/${string}`;

/**
 * @param part - A part.
 * @returns Its key.
 */
export function partKey(part: PartId): PartKey {
  return `${part.module}/${part.name}`;
}

/** The most modules a file may list; the log accepts the same number, so a file that opens can be logged. */
export const MAX_MODULES = 16;

/** One file the manifest vouches for. */
export const manifestPartSchema = z.object({
  name: z.string().regex(PART_NAME_PATTERN),
  module: z.string().regex(MODULE_NAME_PATTERN),
  file: z.string(),
  kind: z.enum(['json', 'jsonl']),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
});

/** One module the file holds data for, with the version it was written in. */
export const manifestModuleSchema = z.object({ version: z.number().int().min(1) });

/**
 * `manifest.json`: the container version, the modules present with their versions, the app that
 * wrote it and a checksum per part (AD-2). A part names a module the file lists, no module has two
 * parts of one name, and no two parts share a file.
 */
export const manifestSchema = z
  .object({
    format: z.literal('folio'),
    formatVersion: z.number().int().min(1),
    appVersion: z.string().optional(),
    modules: z.record(z.string().regex(MODULE_NAME_PATTERN), manifestModuleSchema),
    parts: z.array(manifestPartSchema),
  })
  .refine(
    (manifest) =>
      Object.keys(manifest.modules).length <= MAX_MODULES &&
      !(SHARED_MODULE in manifest.modules) &&
      manifest.parts.every(
        (part) => part.module === SHARED_MODULE || Object.hasOwn(manifest.modules, part.module),
      ) &&
      new Set(manifest.parts.map(partKey)).size === manifest.parts.length &&
      new Set(manifest.parts.map((part) => part.file)).size === manifest.parts.length,
  );

/** A parsed manifest. */
export type Manifest = z.output<typeof manifestSchema>;
