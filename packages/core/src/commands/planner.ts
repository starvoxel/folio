// ------------------------------
// planner.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The shape of the functions that plan commands, for a module to type its own by (AD-4). */

import type { BudgetModel } from '../budget/model.js';
import type { YearMonth } from '../domain/local-date.js';
import type { Result } from '../support/result.js';
import type { ChangeSet } from './change-set.js';
import type { SharedFailure } from './failure.js';

/** A plan: the change set, or a refusal with a shared code or one of the module's `Code`s. */
export type Planned<Code extends string = never> = Result<
  ChangeSet,
  SharedFailure | { readonly code: Code }
>;

/** What a planner may read besides the model. */
export interface PlanContext {
  /**
   * For a command that changes many months and leaves the locked ones out, such as saving a rule
   * (C1.12). The lock guard still checks every plan.
   */
  readonly lockedMonths: readonly YearMonth[];
}

/** One planning function for every kind in a union of commands, so none can be left out. */
export type Planners<C extends { readonly kind: string }, Code extends string = never> = {
  readonly [K in C['kind']]: (
    model: BudgetModel,
    command: Extract<C, { readonly kind: K }>,
    context: PlanContext,
  ) => Planned<Code>;
};
