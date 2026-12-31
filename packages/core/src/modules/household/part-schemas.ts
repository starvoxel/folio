// ------------------------------
// part-schemas.ts
//
// Author: Starvoxel AI Agent - 2026-12-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Validation schemas for the household module's parts: account settings, preferences, categories,
 * transactions and transfers.
 */

import { z } from 'zod';

import { idSchema, localDateSchema, moneySchema } from '../../support/schema.js';
import { TRANSFER_TREATMENT } from './household-account.js';
import {
  DEFAULT_PENDING_CLEAR_DAYS,
  DEFAULT_PENDING_DAYS,
  isPendingDays,
  isTransferWindow,
  type HouseholdPreferences,
} from './household-preferences.js';
import { isOwnProfile, providerProfileSchema } from './import/provider-profile.js';
import {
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  SUSPICIOUS_CODE,
  thresholdProblems,
  type SuspiciousCode,
} from './import/suspicious-checks.js';
import {
  TRANSFER_DECISION,
  TRANSFER_DESTINATION,
  type TransferDecision,
} from './transfer-decision.js';
import {
  CATEGORY_SET_BY,
  sumOfLines,
  type CategorySetBy,
  type Transaction,
} from './transaction.js';

const accountId = idSchema<'Account'>();
const categoryId = idSchema<'Category'>();
const setByValues = Object.values(CATEGORY_SET_BY) as [CategorySetBy, ...CategorySetBy[]];
const suspiciousCodes = Object.values(SUSPICIOUS_CODE) as [SuspiciousCode, ...SuspiciousCode[]];

/** The `account-settings` part: what the household module says about accounts, keyed by account id. */
export const accountSettingsPartSchema = z.array(
  z.object({
    id: accountId,
    provider: z.string().nullable(),
    includeInAnalysis: z.boolean(),
    transferTreatment: z.enum(TRANSFER_TREATMENT),
    // A file from before imports could be suggested has none.
    importOrder: z.number().int().positive().nullable().default(null),
  }),
);

const thresholdsSchema = z
  .object({
    largeAmount: moneySchema,
    largeMultiple: z.number(),
    repeatCount: z.number(),
    repeatWindowDays: z.number(),
    normMultiple: z.number(),
    normMinRows: z.number(),
    homeCurrency: z.string(),
  })
  .refine((thresholds) => thresholdProblems(thresholds).length === 0, { error: 'Out of range' });

const ownProfileSchema = providerProfileSchema.refine(isOwnProfile, {
  error: 'Not a profile the household made',
});

const pendingDaysSchema = z.number().refine(isPendingDays, { error: 'Out of range' });

/** The `preferences` part: the household-level settings of the module (AD-11). */
export const preferencesPartSchema: z.ZodType<HouseholdPreferences> = z.object({
  transferWindowDays: z.number().refine(isTransferWindow, { error: 'Out of range' }),
  // A file from before these settings has none of them.
  pendingMatchDays: pendingDaysSchema.default(DEFAULT_PENDING_DAYS),
  pendingWaitDays: pendingDaysSchema.default(DEFAULT_PENDING_DAYS),
  pendingClearDays: pendingDaysSchema.nullable().default(DEFAULT_PENDING_CLEAR_DAYS),
  suspiciousThresholds: thresholdsSchema.default(DEFAULT_SUSPICIOUS_THRESHOLDS),
  providerProfiles: z.array(ownProfileSchema).default([]),
});

/** The `categories` part: a flat list, each with its parent or null. */
export const categoriesPartSchema = z.array(
  z.object({
    id: categoryId,
    name: z.string(),
    parentId: categoryId.nullable(),
    // A file from before categories could be archived has none.
    isArchived: z.boolean().default(false),
  }),
);

const lineSchema = z
  .object({
    amount: moneySchema,
    categoryId: categoryId.nullable(),
    setBy: z.enum(setByValues),
    // A file from before rules ran has none.
    ruleId: idSchema<'Rule'>().nullable().default(null),
  })
  .refine((line) => (line.setBy === CATEGORY_SET_BY.none) === (line.categoryId === null), {
    error: 'A line has a category exactly when it was set',
  })
  .refine((line) => (line.setBy === CATEGORY_SET_BY.rule) === (line.ruleId !== null), {
    error: 'A line names a rule exactly when one set it',
  });

/**
 * One line of the `transactions` part (AD-6). A line that breaks a rule, such as lines that do not
 * sum to the amount, is dropped on its own like any damaged JSONL line.
 */
export const transactionLineSchema: z.ZodType<Transaction> = z
  .object({
    id: idSchema<'Transaction'>(),
    accountId,
    date: localDateSchema,
    description: z.string(),
    // A file from before imports kept it has none.
    merchantCategory: z.string().min(1).nullable().default(null),
    amount: moneySchema,
    source: z.object({
      fileHash: z.string().regex(/^[0-9a-f]{64}$/u),
      line: z.number().int().positive(),
      raw: z.string(),
    }),
    // A file from before pending rows were imported has only posted ones.
    pending: z.boolean().default(false),
    pendingSeenOn: localDateSchema.nullable().default(null),
    lines: z.array(lineSchema).min(1),
    suspicious: z
      .object({ codes: z.array(z.enum(suspiciousCodes)).min(1), dismissed: z.boolean() })
      .nullable(),
    fraud: z.object({ note: z.string().min(1) }).nullable(),
    // A file from before notes has none.
    note: z.string().min(1).nullable().default(null),
  })
  .refine((transaction) => sumOfLines(transaction.lines) === transaction.amount, {
    error: 'Lines do not sum to the amount',
  });

const lineRefSchema = z.object({
  transactionId: idSchema<'Transaction'>(),
  line: z.number().int().nonnegative(),
});
const decisionId = idSchema<'TransferDecision'>();

/** One line of the `transfers` part: a decision about a transfer (T1.2, T1.13). */
export const transferLineSchema: z.ZodType<TransferDecision> = z.discriminatedUnion('kind', [
  z.object({
    id: decisionId,
    kind: z.enum([TRANSFER_DECISION.confirmed, TRANSFER_DECISION.dismissed]),
    from: lineRefSchema,
    to: lineRefSchema,
  }),
  z.object({
    id: decisionId,
    kind: z.literal(TRANSFER_DECISION.markedOut),
    from: lineRefSchema,
    destination: z.discriminatedUnion('kind', [
      z.object({ kind: z.enum([TRANSFER_DESTINATION.savings, TRANSFER_DESTINATION.spending]) }),
      z.object({
        kind: z.literal(TRANSFER_DESTINATION.investment),
        entryId: idSchema<'Entry'>(),
      }),
    ]),
  }),
]);
