// ------------------------------
// model.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The in-memory budget (AD-1): the file's settings, setup progress, accounts and observations, with
 * the fields each module adds.
 */

import type { PartKey } from '../file/manifest.js';
import type { LocalDate } from '../domain/local-date.js';
import type { ModuleFields } from '../module-host/module-types.js';
import type { Account } from '../shared/account.js';
import type { Observation } from '../shared/observation.js';

/** The name of a finished step of the setup dialog; a module names the steps it adds. */
export type SetupStep = string;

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
export interface BudgetModel extends ModuleFields {
  readonly settings: HouseholdSettings;
  readonly accounts: readonly Account[];
  /** Dated values for accounts and entries, oldest added first. */
  readonly observations: readonly Observation[];
  /** The content of each part of a registered module this model has no typed field for. */
  readonly moduleParts: Readonly<Partial<Record<PartKey, unknown>>>;
}
