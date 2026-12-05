// ------------------------------
// part-schemas.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { z } from 'zod';

import { ACCOUNT_TYPES } from '../shared/account.js';
import { OBSERVATION_SOURCE, type ObservationSource } from '../shared/observation.js';
import { MAX_MODULES, MODULE_NAME_PATTERN } from './manifest.js';
import { idSchema, localDateSchema, moneySchema } from '../support/schema.js';

const accountId = idSchema<'Account'>();
const categoryId = idSchema<'Category'>();
const personId = idSchema<'Person'>();
const observationSources = Object.values(OBSERVATION_SOURCE) as [
  ObservationSource,
  ...ObservationSource[],
];

const archivePeriodSchema = z.object({
  archivedFrom: localDateSchema,
  unarchivedOn: localDateSchema.nullable(),
});

/** The `accounts` part: a list of accounts. */
export const accountsPartSchema = z.array(
  z.object({
    id: accountId,
    name: z.string(),
    type: z.enum(ACCOUNT_TYPES),
    owners: z.array(personId),
    archivePeriods: z.array(archivePeriodSchema),
    startingBalance: z.object({ amount: moneySchema, on: localDateSchema.nullable() }).nullable(),
  }),
);

/** One line of the `observations` part (AD-2). */
export const observationLineSchema = z.object({
  id: idSchema<'Observation'>(),
  subject: accountId.or(idSchema<'Entry'>()),
  date: localDateSchema,
  value: moneySchema,
  source: z.enum(observationSources),
  note: z.string().optional(),
});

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

/** The `settings` part: household settings and where setup stands. */
export const settingsPartSchema = z.object({
  name: z.string(),
  createdOn: localDateSchema,
  setup: z.object({ completedSteps: z.array(z.enum(['accounts', 'categories', 'import'])) }),
  enabledModules: z.array(z.string().regex(MODULE_NAME_PATTERN)).max(MAX_MODULES),
});

/** A part whose owning plan has not landed: any list, carried through unread. */
export const carriedJsonSchema = z.array(z.unknown());

/** One line of a JSONL part whose owning plan has not landed: any object. */
export const carriedLineSchema = z.record(z.string(), z.unknown());
