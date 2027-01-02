// ------------------------------
// parts.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * What the app knows about a part of the file: its kind, owner, file name and field in the model.
 */

import type { z } from 'zod';

import type { ModuleFields } from '../module-host/module-types.js';
import { partKey, SHARED_MODULE } from './manifest.js';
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
  /** The model's field the part is read into, when its module gives it one. */
  readonly field?: keyof ModuleFields;
}

/** The names of the shared core's parts the model has typed fields for. */
export const SHARED_PART = {
  settings: 'settings',
  accounts: 'accounts',
  observations: 'observations',
} as const;

/** Their keys. */
const SHARED_FIELDS: ReadonlySet<string> = new Set(
  [SHARED_PART.settings, SHARED_PART.accounts, SHARED_PART.observations].map((name) =>
    partKey({ module: SHARED_MODULE, name }),
  ),
);

/**
 * @param spec - A part.
 * @returns True when the model has a typed field for it; any other part of a registered module is
 * kept in `moduleParts`.
 */
export function isTyped(spec: PartSpec): boolean {
  return spec.field !== undefined || SHARED_FIELDS.has(partKey(spec));
}

/** The extension of each part kind's file. */
const EXTENSION: Readonly<Record<PartKind, string>> = { json: 'json', jsonl: 'jsonl' };

/** The type of one record of a list field; a field that is not a list has none. */
type RecordOf<F> = F extends readonly (infer T)[] ? T : never;

/** A part read into a field of the model, with a schema and an empty content of the field's type. */
type FieldPart = {
  [F in keyof ModuleFields]: {
    readonly name: string;
    readonly field: F;
    readonly carried: false;
    readonly empty: ModuleFields[F];
  } & (
    | { readonly kind: 'json'; readonly schema: z.ZodType<ModuleFields[F]> }
    | { readonly kind: 'jsonl'; readonly schema: z.ZodType<RecordOf<ModuleFields[F]>> }
  );
}[keyof ModuleFields];

/** A part with no field of its own in the model. */
type PlainPart = Omit<PartSpec, 'module' | 'fileName' | 'field'> & { readonly field?: never };

/** What one module says about one of its parts; the rest of the spec follows from it. */
export type PartDeclaration = FieldPart | PlainPart;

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
  {
    name: SHARED_PART.settings,
    kind: 'json',
    schema: settingsPartSchema,
    carried: false,
    empty: {},
  },
  {
    name: SHARED_PART.accounts,
    kind: 'json',
    schema: accountsPartSchema,
    carried: false,
    empty: [],
  },
  {
    name: SHARED_PART.observations,
    kind: 'jsonl',
    schema: observationLineSchema,
    carried: false,
    empty: [],
  },
  { name: 'months', kind: 'json', schema: carriedJsonSchema, carried: true, empty: [] },
  { name: 'audit', kind: 'jsonl', schema: carriedLineSchema, carried: true, empty: [] },
]);
