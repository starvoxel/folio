// ------------------------------
// part-schemas.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Validation schemas for the shared parts of a file: accounts, observations and settings. */

import { z } from 'zod';

import { ACCOUNT_TYPES } from '../shared/account.js';
import { OBSERVATION_SOURCE, type ObservationSource } from '../shared/observation.js';
import { MAX_MODULES, MODULE_NAME_PATTERN } from './manifest.js';
import { idSchema, localDateSchema, moneySchema } from '../support/schema.js';

const accountId = idSchema<'Account'>();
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

/** The most setup steps a file may record: far more than the setup dialog has screens. */
const MAX_SETUP_STEPS = 64;

/** The `settings` part: household settings and where setup stands. */
export const settingsPartSchema = z.object({
  name: z.string(),
  createdOn: localDateSchema,
  setup: z.object({
    completedSteps: z.array(z.string().regex(MODULE_NAME_PATTERN)).max(MAX_SETUP_STEPS),
  }),
  enabledModules: z.array(z.string().regex(MODULE_NAME_PATTERN)).max(MAX_MODULES),
});

/** A part whose owning plan has not landed: any list, carried through unread. */
export const carriedJsonSchema = z.array(z.unknown());

/** One line of a JSONL part whose owning plan has not landed: any object. */
export const carriedLineSchema = z.record(z.string(), z.unknown());
