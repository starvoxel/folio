// ------------------------------
// part-schemas.ts
//
// Author: Starvoxel AI Agent - 2026-12-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Validation schemas for the household module's parts: account settings and categories. */

import { z } from 'zod';

import { idSchema } from '../../support/schema.js';

const accountId = idSchema<'Account'>();
const categoryId = idSchema<'Category'>();

/** The `account-settings` part: what the household module says about accounts, keyed by account id. */
export const accountSettingsPartSchema = z.array(
  z.object({
    id: accountId,
    provider: z.string().nullable(),
    includeInAnalysis: z.boolean(),
    transferTreatment: z.enum(['notApplicable', 'savings', 'spending']),
  }),
);

/** The `categories` part: a flat list, each with its parent or null. */
export const categoriesPartSchema = z.array(
  z.object({ id: categoryId, name: z.string(), parentId: categoryId.nullable() }),
);
