// ------------------------------
// model.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import type { Clock } from '../domain/clock.js';
import type { LocalDate } from '../domain/local-date.js';
import type { Account } from '../shared/account.js';
import type { HouseholdAccount } from '../modules/household/household-account.js';
import type { Observation } from '../shared/observation.js';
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
}

/** The budget held in memory (AD-1); every edit goes through a command (AD-4). */
export interface BudgetModel {
  readonly settings: HouseholdSettings;
  readonly accounts: readonly Account[];
  /** Household settings by account id; an account may have none. */
  readonly householdAccounts: readonly HouseholdAccount[];
  /** Dated values for accounts and entries, oldest added first. */
  readonly observations: readonly Observation[];
  readonly categories: readonly Category[];
}

/**
 * Make the model a new file starts with: no accounts, only the Income category.
 * @param name - The budget name.
 * @param clock - Supplies the creation date.
 * @returns The new model.
 */
export function createBudget(name: string, clock: Clock): BudgetModel {
  return {
    settings: { name, createdOn: clock.today(), setup: { completedSteps: [] } },
    accounts: [],
    householdAccounts: [],
    observations: [],
    categories: [{ id: INCOME_CATEGORY_ID, name: INCOME_CATEGORY_NAME, parentId: null }],
  };
}
