// ------------------------------
// register.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Registers the household module with the shared core: everything the core knows of it is here. */

import type { CoreModule } from '../../module-host/module-host.js';
import { HOUSEHOLD_ACCOUNTS, type HouseholdAccountInput } from './account-settings.js';
import type { Category } from './category.js';
import { HOUSEHOLD_CHANGES, type HouseholdAuditFields, type HouseholdChanges } from './changes.js';
import {
  HOUSEHOLD_PLANNERS,
  type HouseholdCommand,
  type HouseholdFailureCode,
} from './commands.js';
import { enableHousehold } from './enable-household.js';
import type { HouseholdAccount } from './household-account.js';
import type { HouseholdPreferences } from './household-preferences.js';
import { checkHousehold } from './model-check.js';
import { HOUSEHOLD_MODULE } from './module-name.js';
import { HOUSEHOLD_DECLARATIONS } from './parts.js';
import type { Rule } from './rules/rule.js';
import type { Transaction } from './transaction.js';
import type { TransferDecision } from './transfer-decision.js';

declare module '../../module-host/module-types.js' {
  interface ModuleCommands {
    readonly household: HouseholdCommand;
  }

  interface ModuleFailures {
    readonly household: HouseholdFailureCode;
  }

  interface ModuleFields {
    /** Household settings by account id; an account may have none. */
    readonly householdAccounts: readonly HouseholdAccount[];
    readonly householdPreferences: HouseholdPreferences;
    readonly categories: readonly Category[];
    /** The transactions (AD-6), in the order they were added. */
    readonly transactions: readonly Transaction[];
    /** What was decided about transfers, oldest first; suggestions are never stored. */
    readonly transfers: readonly TransferDecision[];
    /** The categorization rules, in no particular order (C1.3); `orderRules` ranks them. */
    readonly rules: readonly Rule[];
  }

  interface ModuleAccountInput {
    /** Omitted: the type's defaults. Null: none, for a file without Household. */
    readonly household?: HouseholdAccountInput | null;
  }

  interface ModuleAccountChanges {
    /** An account without settings gets them, so one of type Other needs its analysis choice. */
    readonly household?: HouseholdAccountInput;
  }

  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- adds the module's kinds
  interface ModuleChanges extends HouseholdChanges {}

  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- adds the module's fields
  interface ModuleAuditFields extends HouseholdAuditFields {}
}

/** The household module: account settings, categories, transactions and rules. */
export const householdModule: CoreModule = {
  name: HOUSEHOLD_MODULE,
  version: 1,
  register: (host) => {
    host.addParts(HOUSEHOLD_DECLARATIONS);
    host.addPlanners(HOUSEHOLD_PLANNERS);
    host.addChanges(HOUSEHOLD_CHANGES);
    host.joinAccounts(HOUSEHOLD_ACCOUNTS);
    host.checkModel(checkHousehold);
    host.whenEnabled(enableHousehold);
  },
};
