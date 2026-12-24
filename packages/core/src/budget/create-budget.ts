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
import { SHIPPED_REGISTRY } from '../startup.js';
import type { BudgetModel } from './model.js';

/**
 * Make the model a new file starts with: no accounts, and what each module needs when it is on.
 * @param name - The budget name.
 * @param clock - Supplies the creation date.
 * @param enabledModules - The modules to switch on; every registered one unless the caller says.
 * @param registry - The registered modules; the shipped ones unless a test passes its own.
 * @returns The new model.
 */
export function createBudget(
  name: string,
  clock: Clock,
  enabledModules?: readonly string[],
  registry: ModuleRegistry = SHIPPED_REGISTRY,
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
  return enabled.reduce<BudgetModel>(
    (model, module) =>
      applyChangeSet(
        model,
        { parts: definitionOf(registry, module)?.onEnable?.(model) ?? [], touchedMonths: [] },
        registry,
      ),
    bare,
  );
}
