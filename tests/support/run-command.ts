// ------------------------------
// run-command.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Runs commands in tests, where an outcome other than the expected one fails the test. */

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { applyCommand } from '../../packages/core/src/commands/apply-command.js';
import type {
  Command,
  CommandContext,
  CommandFailure,
} from '../../packages/core/src/commands/command.js';
import type { YearMonth } from '../../packages/core/src/domain/local-date.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/file/module-registry.js';

/**
 * @param lockedMonths - The months that are locked.
 * @returns A context with those locks, the shipped modules and no references.
 */
export function contextWith(lockedMonths: readonly YearMonth[] = []): CommandContext {
  return { lockedMonths, modulesReferencing: () => [], registry: SHIPPED_REGISTRY };
}

/**
 * @param model - The starting model.
 * @param command - The command to run.
 * @param context - The context, by default one with no locks.
 * @returns The new model.
 * @throws {Error} When the command was refused.
 */
export function run(model: BudgetModel, command: Command, context = contextWith()): BudgetModel {
  const result = applyCommand(model, command, context);
  if (!result.ok) {
    throw new Error(`Refused: ${result.error.code}`);
  }
  return result.value.model;
}

/**
 * @param model - The starting model.
 * @param command - The command to run.
 * @param context - The context, by default one with no locks.
 * @returns The refusal.
 * @throws {Error} When the command was accepted.
 */
export function refusal(
  model: BudgetModel,
  command: Command,
  context = contextWith(),
): CommandFailure {
  const result = applyCommand(model, command, context);
  if (result.ok) {
    throw new Error('Expected a refusal');
  }
  return result.error;
}
