// ------------------------------
// model.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The in-memory budget (AD-1): household settings, setup progress, accounts, categories,
 * observations and transactions, plus the function that creates an empty one.
 */

import type { Clock } from '../domain/clock.js';
import type { LocalDate } from '../domain/local-date.js';
import { MODULE } from '../file/modules.js';
import type { Account } from '../shared/account.js';
import type { HouseholdAccount } from '../modules/household/household-account.js';
import {
  DEFAULT_HOUSEHOLD_PREFERENCES,
  type HouseholdPreferences,
} from '../modules/household/household-preferences.js';
import type { Observation } from '../shared/observation.js';
import type { Transaction } from '../modules/household/transaction.js';
import type { Rule } from '../modules/household/rules/rule.js';
import type { TransferDecision } from '../modules/household/transfer-decision.js';
import {
  INCOME_CATEGORY_ID,
  INCOME_CATEGORY_NAME,
  type Category,
} from '../modules/household/category.js';

/** The steps of the setup dialog, in order. */
export type SetupStep = 'accounts' | 'categories' | 'import';

/** Where setup stands, so unfinished steps can be reached from their normal screens (S1.11). */
export interface SetupState {
  readonly completedSteps: readonly SetupStep[];
}

/** Household-level settings that live in the file (AD-11). */
export interface HouseholdSettings {
  readonly name: string;
  readonly createdOn: LocalDate;
  readonly setup: SetupState;
  /** The modules switched on; a file can hold a module's data while it is off (AD-11). */
  readonly enabledModules: readonly string[];
}

/** The budget held in memory (AD-1); every edit goes through a command (AD-4). */
export interface BudgetModel {
  readonly settings: HouseholdSettings;
  readonly accounts: readonly Account[];
  /** Household settings by account id; an account may have none. */
  readonly householdAccounts: readonly HouseholdAccount[];
  readonly householdPreferences: HouseholdPreferences;
  /** Dated values for accounts and entries, oldest added first. */
  readonly observations: readonly Observation[];
  readonly categories: readonly Category[];
  /** The household module's transactions (AD-6), in the order they were added. */
  readonly transactions: readonly Transaction[];
  /** What was decided about transfers, oldest first; suggestions are never stored. */
  readonly transfers: readonly TransferDecision[];
  /** The categorization rules, in no particular order (C1.3); `orderRules` ranks them. */
  readonly rules: readonly Rule[];
  /** The content of each part of a registered module this model has no typed field for, by part name. */
  readonly moduleParts: Readonly<Record<string, unknown>>;
}

/**
 * Make the model a new file starts with: no accounts, and the Income category when Household is on.
 * @param name - The budget name.
 * @param clock - Supplies the creation date.
 * @param enabledModules - The modules to switch on; both shipped ones unless the caller says.
 * @returns The new model.
 */
export function createBudget(
  name: string,
  clock: Clock,
  enabledModules: readonly string[] = [MODULE.household, MODULE.networth],
): BudgetModel {
  const household = enabledModules.includes(MODULE.household);
  return {
    settings: { name, createdOn: clock.today(), setup: { completedSteps: [] }, enabledModules },
    accounts: [],
    householdAccounts: [],
    householdPreferences: DEFAULT_HOUSEHOLD_PREFERENCES,
    observations: [],
    categories: household
      ? [{ id: INCOME_CATEGORY_ID, name: INCOME_CATEGORY_NAME, parentId: null }]
      : [],
    transactions: [],
    transfers: [],
    rules: [],
    moduleParts: {},
  };
}
