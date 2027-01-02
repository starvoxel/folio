// ------------------------------
// create-budget.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Creates the budget a new file starts with. */

import { applyChangeSet } from '../commands/change-set.js';
import type { Clock } from '../domain/clock.js';
import { definitionOf, moduleFields, type ModuleRegistry } from '../file/module-registry.js';
import type { BudgetModel } from './model.js';

/**
 * Make the model a new file starts with: no accounts, and what each module needs when it is on.
 * @param name - The budget name.
 * @param clock - Supplies the creation date.
 * @param registry - The registered modules.
 * @param enabledModules - The modules to switch on; every registered one unless the caller says.
 * @returns The new model.
 */
export function createBudget(
  name: string,
  clock: Clock,
  registry: ModuleRegistry,
  enabledModules?: readonly string[],
): BudgetModel {
  const enabled = enabledModules ?? registry.definitions.map((definition) => definition.name);
  const bare: BudgetModel = {
    ...moduleFields(registry, (spec) => spec.empty),
    settings: {
      name,
      createdOn: clock.today(),
      setup: { completedSteps: [] },
      enabledModules: enabled,
    },
    accounts: [],
    observations: [],
    moduleParts: {},
  };
  return enabled.reduce<BudgetModel>((model, module) => {
    // With no accounts there is no choice a module could refuse.
    const needed = definitionOf(registry, module)?.onEnable?.(model, []);
    const parts = needed?.ok === true ? needed.value : [];
    return applyChangeSet(model, { parts, touchedMonths: [] }, registry);
  }, bare);
}
