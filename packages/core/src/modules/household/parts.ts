// ------------------------------
// parts.ts
//
// Author: Starvoxel AI Agent - 2026-12-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The parts the household module writes into a file, declared for the part registry. */

import type { PartDeclaration } from '../../file/parts.js';
import { DEFAULT_HOUSEHOLD_PREFERENCES } from './household-preferences.js';
import {
  accountSettingsPartSchema,
  categoriesPartSchema,
  preferencesPartSchema,
  transactionLineSchema,
  transferLineSchema,
} from './part-schemas.js';
import { rulesPartSchema } from './rules/rule-schema.js';

/** The household module: account settings, preferences, categories, transactions, transfers and rules. */
export const HOUSEHOLD_DECLARATIONS: readonly PartDeclaration[] = [
  {
    name: 'account-settings',
    field: 'householdAccounts',
    kind: 'json',
    schema: accountSettingsPartSchema,
    carried: false,
    empty: [],
  },
  {
    name: 'preferences',
    field: 'householdPreferences',
    kind: 'json',
    schema: preferencesPartSchema,
    carried: false,
    empty: DEFAULT_HOUSEHOLD_PREFERENCES,
  },
  {
    name: 'categories',
    field: 'categories',
    kind: 'json',
    schema: categoriesPartSchema,
    carried: false,
    empty: [],
  },
  {
    name: 'transactions',
    field: 'transactions',
    kind: 'jsonl',
    schema: transactionLineSchema,
    carried: false,
    empty: [],
  },
  {
    name: 'transfers',
    field: 'transfers',
    kind: 'jsonl',
    schema: transferLineSchema,
    carried: false,
    empty: [],
  },
  {
    name: 'rules',
    field: 'rules',
    kind: 'json',
    schema: rulesPartSchema,
    carried: false,
    empty: [],
  },
];
