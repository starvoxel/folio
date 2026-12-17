// ------------------------------
// fixture-module.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * A module that exists only for tests: it ties records to accounts and adds a close item, to
 * exercise the module contract.
 */

import { z } from 'zod';

import {
  createModuleRegistry,
  SHIPPED_REGISTRY,
  type ModuleDefinition,
} from './module-registry.js';
import { REFERENCEABLE_KIND } from '../shared/module-contract.js';
import { idSchema } from '../support/schema.js';

/** The part the fixture module writes: plots, each tied to an account. */
export const FIXTURE_PART = 'garden-plots';

const plotsSchema = z.array(z.object({ plot: z.string(), account: idSchema<'Account'>() }));

/** A module that exists for tests only: it ties records to accounts and adds a close item. */
export const FIXTURE_MODULE: ModuleDefinition = {
  name: 'garden',
  version: 1,
  migrations: [],
  parts: [{ name: FIXTURE_PART, kind: 'json', schema: plotsSchema, carried: false, empty: [] }],
  references: [
    {
      kind: REFERENCEABLE_KIND.account,
      part: FIXTURE_PART,
      idsIn: (content) => plotsSchema.parse(content).map((plot) => plot.account),
    },
  ],
  close: { items: () => [{ code: 'waterPlots' }], freeze: () => ({}) },
  published: [{ name: 'plotCount', read: (content: unknown) => plotsSchema.parse(content).length }],
};

/** The shipped modules and the fixture. */
export const FIXTURE_REGISTRY = createModuleRegistry([
  ...SHIPPED_REGISTRY.definitions,
  FIXTURE_MODULE,
]);
