// ------------------------------
// parts.ts
//
// Author: Starvoxel AI Agent - 2026-12-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { carriedJsonSchema } from '../../file/part-schemas.js';
import type { PartDeclaration } from '../../file/parts.js';

/** The net worth module. */
export const NETWORTH_DECLARATIONS: readonly PartDeclaration[] = [
  { name: 'networth', kind: 'json', schema: carriedJsonSchema, carried: true, empty: [] },
];
