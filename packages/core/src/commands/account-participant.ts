// ------------------------------
// account-participant.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What a module does when the shared core adds, edits or deletes an account (AD-2). */

import type { BudgetModel } from '../budget/model.js';
import type { ModuleFailureCode } from '../budget/module-command.js';
import type { ModuleAccountChanges, ModuleAccountInput } from '../module-host/module-types.js';
import type { Account } from '../shared/account.js';
import type { Result } from '../support/result.js';
import type { ChangePart } from './change-set.js';

/** The changes a module adds to an account command, or why it refuses the command. */
export type AccountPlan = Result<readonly ChangePart[], { readonly code: ModuleFailureCode }>;

/** What the person chose about an account when switching a module on, under the module's name. */
export type EnableChoice = ModuleAccountInput & { readonly id: Account['id'] };

/** A module's part in the account commands. */
export interface AccountParticipant {
  /** Whether the module holds records of the account, which then keeps its type and cannot go. */
  readonly holdsRecords: (model: BudgetModel, id: Account['id']) => boolean;
  /** The account is not in the model yet. */
  readonly add: (model: BudgetModel, account: Account, input: ModuleAccountInput) => AccountPlan;
  /** The account is as it will be after the edit. */
  readonly edit: (
    model: BudgetModel,
    account: Account,
    changes: ModuleAccountChanges,
  ) => AccountPlan;
  /** What goes with an account that is deleted. */
  readonly remove: (model: BudgetModel, id: Account['id']) => readonly ChangePart[];
}
