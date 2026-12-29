// ------------------------------
// commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every command the household module adds, composed from its areas for the registry (AD-4). */

import type { Planners } from '../../commands/planner.js';
import type { AccountSettingsFailureCode } from './account-settings.js';
import {
  CATEGORY_PLANNERS,
  type CategoryCommand,
  type CategoryFailureCode,
} from './category-commands.js';
import {
  PENDING_PLANNERS,
  type PendingCommand,
  type PendingFailureCode,
} from './pending-commands.js';
import {
  PREFERENCE_PLANNERS,
  type PreferenceCommand,
  type PreferenceFailureCode,
} from './preference-commands.js';
import {
  TRANSACTION_PLANNERS,
  type TransactionCommand,
  type TransactionFailureCode,
} from './transaction-commands.js';
import {
  TRANSFER_PLANNERS,
  type TransferCommand,
  type TransferFailureCode,
} from './transfer-commands.js';

/** Every household command. */
export type HouseholdCommand =
  CategoryCommand | PendingCommand | PreferenceCommand | TransactionCommand | TransferCommand;

/** Every refusal code only the household module gives. */
export type HouseholdFailureCode =
  | AccountSettingsFailureCode
  | CategoryFailureCode
  | PendingFailureCode
  | PreferenceFailureCode
  | TransactionFailureCode
  | TransferFailureCode;

/** The planning functions the module registers. */
export const HOUSEHOLD_PLANNERS: Planners<HouseholdCommand, HouseholdFailureCode> = {
  ...CATEGORY_PLANNERS,
  ...PENDING_PLANNERS,
  ...PREFERENCE_PLANNERS,
  ...TRANSACTION_PLANNERS,
  ...TRANSFER_PLANNERS,
};
