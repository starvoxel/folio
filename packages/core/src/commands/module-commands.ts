// ------------------------------
// module-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Plans for the commands that switch a module on or off, which move its parts in and out of the
 * model.
 */

import type { BudgetModel } from '../budget/model.js';
import { definitionOf, partsOf } from '../file/module-registry.js';
import { TYPED_PARTS } from '../file/parts.js';
import { err, ok, type Result } from '../support/result.js';
import { PART_KIND, type ChangePart, type ChangeSet } from './change-set.js';
import type { COMMAND_KIND, Command, CommandContext, CommandFailure } from './command.js';
import { FAILURE } from './failure.js';

type Planned = Result<ChangeSet, CommandFailure>;

/**
 * Switch a module on: it joins the enabled list, and the model gets what the module needs and an
 * empty content for each of its parts that is not there yet.
 * @param model - The model.
 * @param command - The enable command.
 * @param context - The registered modules.
 * @returns The plan.
 */
export function planEnableModule(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.enableModule }>,
  context: CommandContext,
): Planned {
  const definition = definitionOf(context.registry, command.module);
  if (definition === undefined) {
    return err({ code: FAILURE.unknownModule });
  }
  if (model.settings.enabledModules.includes(command.module)) {
    return err({ code: FAILURE.alreadyEnabled });
  }
  const empties: ChangePart[] = partsOf(context.registry)
    .filter(
      (spec) =>
        spec.module === command.module &&
        !spec.carried &&
        !Object.hasOwn(model.moduleParts, spec.name),
    )
    .filter((spec) => !TYPED_PARTS.has(spec.name))
    .map((spec) => ({
      kind: PART_KIND.modulePart,
      scope: 'global',
      name: spec.name,
      before: null,
      after: { value: spec.empty },
    }));
  return ok({
    parts: [
      {
        kind: PART_KIND.enabledModules,
        scope: 'global',
        before: model.settings.enabledModules,
        after: [...model.settings.enabledModules, command.module],
      },
      ...(definition.onEnable?.(model) ?? []),
      ...empties,
    ],
    touchedMonths: [],
  });
}

/**
 * Switch a module off. Its data stays in the file and closed months keep what they were frozen with.
 * @param model - The model.
 * @param command - The disable command.
 * @param context - The registered modules.
 * @returns The plan.
 */
export function planDisableModule(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.disableModule }>,
  context: CommandContext,
): Planned {
  if (definitionOf(context.registry, command.module) === undefined) {
    return err({ code: FAILURE.unknownModule });
  }
  if (!model.settings.enabledModules.includes(command.module)) {
    return err({ code: FAILURE.notEnabled });
  }
  return ok({
    parts: [
      {
        kind: PART_KIND.enabledModules,
        scope: 'global',
        before: model.settings.enabledModules,
        after: model.settings.enabledModules.filter((name) => name !== command.module),
      },
    ],
    touchedMonths: [],
  });
}
