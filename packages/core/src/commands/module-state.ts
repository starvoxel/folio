// ------------------------------
// module-state.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Which registered modules take part in a command on the open budget. */

import type { BudgetModel } from '../budget/model.js';
import type { ModuleDefinition } from '../file/module-registry.js';
import type { CommandContext } from './command.js';

/** The modules a command may meet. */
export type ModuleSetting = Pick<CommandContext, 'registry' | 'carriedModules'>;

/**
 * The modules whose data is in the model. One that is off still guards and cleans up the records it
 * holds; a carried one is only bytes, so it cannot.
 * @param context - The registered and the carried modules.
 * @returns The registered modules that are not carried, in registration order.
 */
export function readableModules(context: ModuleSetting): readonly ModuleDefinition[] {
  return context.registry.definitions.filter(
    ({ name }) => !Object.hasOwn(context.carriedModules, name),
  );
}

/**
 * The modules that act on the budget; the one place that works this out.
 * @param model - The model, whose settings say which modules are on.
 * @param context - The registered and the carried modules.
 * @returns The readable modules that are switched on, in registration order.
 */
export function activeModules(
  model: BudgetModel,
  context: ModuleSetting,
): readonly ModuleDefinition[] {
  return readableModules(context).filter(({ name }) =>
    model.settings.enabledModules.includes(name),
  );
}
