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
import type { ModuleFailureCode } from '../budget/module-command.js';
import { partKey } from '../file/manifest.js';
import { definitionOf, partsOf } from '../file/module-registry.js';
import { isTyped } from '../file/parts.js';
import { err, ok } from '../support/result.js';
import type { EnableChoice } from './account-participant.js';
import { GLOBAL_SCOPE, PART_KIND, type ChangePart } from './change-set.js';
import type { COMMAND_KIND } from './command-kind.js';
import type { Command, CommandContext } from './command.js';
import { FAILURE, type SharedFailure } from './failure.js';
import type { Planned } from './planner.js';

/**
 * Switch a module on: it joins the enabled list, and the model gets what the module needs and an
 * empty content for each of its parts that is not there yet. A carried module is refused: this build
 * cannot read its data, so it could not work.
 * @param model - The model.
 * @param command - The enable command.
 * @param context - The registered and the carried modules.
 * @returns The plan.
 */
export function planEnableModule(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.enableModule }>,
  context: CommandContext,
): Planned<ModuleFailureCode> {
  const definition = definitionOf(context.registry, command.module);
  if (definition === undefined) {
    return err({ code: FAILURE.unknownModule });
  }
  if (Object.hasOwn(context.carriedModules, command.module)) {
    return err({ code: FAILURE.moduleCarried, module: command.module });
  }
  if (model.settings.enabledModules.includes(command.module)) {
    return err({ code: FAILURE.alreadyEnabled });
  }
  const choices = command.accounts ?? [];
  const refused = refuseChoices(model, command.module, choices);
  if (refused !== null) {
    return err(refused);
  }
  const needed = definition.onEnable?.(model, choices) ?? ok([]);
  if (!needed.ok) {
    return needed;
  }
  const empties: ChangePart[] = partsOf(context.registry)
    .filter(
      (spec) =>
        spec.module === command.module &&
        !spec.carried &&
        !Object.hasOwn(model.moduleParts, partKey(spec)),
    )
    .filter((spec) => !isTyped(spec))
    .map((spec) => ({
      kind: PART_KIND.modulePart,
      scope: GLOBAL_SCOPE,
      key: partKey(spec),
      before: null,
      after: { value: spec.empty },
    }));
  return ok({
    parts: [
      {
        kind: PART_KIND.enabledModules,
        scope: GLOBAL_SCOPE,
        before: model.settings.enabledModules,
        after: [...model.settings.enabledModules, command.module],
      },
      ...needed.value,
      ...empties,
    ],
    touchedMonths: [],
  });
}

/**
 * Refuse a choice nothing would take, so none is dropped unsaid. The module itself refuses what it
 * cannot use.
 * @param model - The model.
 * @param module - The module being switched on.
 * @param choices - What the person chose about accounts.
 * @returns The refusal, or null.
 */
function refuseChoices(
  model: BudgetModel,
  module: string,
  choices: readonly EnableChoice[],
): SharedFailure | null {
  for (const [index, { id, ...fields }] of choices.entries()) {
    if (!model.accounts.some((account) => account.id === id)) {
      return { code: FAILURE.unknownAccount };
    }
    const isRepeated = choices.findIndex((choice) => choice.id === id) !== index;
    const isForOthers = Object.keys(fields).some((name) => name !== module);
    if (isRepeated || isForOthers) {
      return { code: FAILURE.unusableChoice };
    }
  }
  return null;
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
        scope: GLOBAL_SCOPE,
        before: model.settings.enabledModules,
        after: model.settings.enabledModules.filter((name) => name !== command.module),
      },
    ],
    touchedMonths: [],
  });
}
