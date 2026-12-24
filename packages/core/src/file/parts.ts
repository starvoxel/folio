// ------------------------------
// parts.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The part registry: each part's kind, owner and file name, and which parts the model has typed
 * fields for.
 */

import type { z } from 'zod';

import { SHARED_MODULE } from './manifest.js';
import {
  accountsPartSchema,
  carriedJsonSchema,
  carriedLineSchema,
  observationLineSchema,
  settingsPartSchema,
} from './part-schemas.js';

/** The part kinds: one JSON value, or one JSON record per line. */
export type PartKind = 'json' | 'jsonl';

/** What the registry knows about one part. */
export interface PartSpec {
  readonly name: string;
  /** The module that owns the part: `shared` for the always-on core (AD-2). */
  readonly module: string;
  readonly kind: PartKind;
  /** The file inside the zip: `<module>/<name>` with the kind's extension. */
  readonly fileName: string;
  /** For `json` the schema of the whole value; for `jsonl` the schema of each line. */
  readonly schema: z.ZodType;
  /** True while the plan that owns the part has not landed; its content is carried, not read. */
  readonly carried: boolean;
  /** The content of a part nobody has written to yet. */
  readonly empty: unknown;
}

/** The parts the model has typed fields for; any other part of a registered module is kept in `moduleParts`. */
export const TYPED_PARTS: ReadonlySet<string> = new Set([
  'settings',
  'accounts',
  'observations',
  'account-settings',
  'preferences',
  'categories',
  'transactions',
  'transfers',
  'rules',
]);

/** The extension of each part kind's file. */
const EXTENSION: Readonly<Record<PartKind, string>> = { json: 'json', jsonl: 'jsonl' };

/** What one module says about one of its parts; the rest of the spec follows from it. */
export type PartDeclaration = Omit<PartSpec, 'module' | 'fileName'>;

/**
 * @param module - The module that owns the parts.
 * @param declarations - Its parts, in the order they are written.
 * @returns The registry entries, each with its file under the module's folder.
 */
export function registryOf(
  module: string,
  declarations: readonly PartDeclaration[],
): readonly PartSpec[] {
  return declarations.map((part) => ({
    ...part,
    module,
    fileName: `${module}/${part.name}.${EXTENSION[part.kind]}`,
  }));
}

/** The always-on core: the file's settings, accounts, observations, the months and the audit log. */
export const SHARED_PARTS = registryOf(SHARED_MODULE, [
  { name: 'settings', kind: 'json', schema: settingsPartSchema, carried: false, empty: {} },
  { name: 'accounts', kind: 'json', schema: accountsPartSchema, carried: false, empty: [] },
  {
    name: 'observations',
    kind: 'jsonl',
    schema: observationLineSchema,
    carried: false,
    empty: [],
  },
  { name: 'months', kind: 'json', schema: carriedJsonSchema, carried: true, empty: [] },
  { name: 'audit', kind: 'jsonl', schema: carriedLineSchema, carried: true, empty: [] },
]);
