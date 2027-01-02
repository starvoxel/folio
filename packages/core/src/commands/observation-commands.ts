// ------------------------------
// observation-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-02
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Plans for adding and removing observations, and the helper that removes those belonging to a
 * deleted subject.
 */

import type { BudgetModel } from '../budget/model.js';
import { modulesMentioning } from '../file/carried-references.js';
import type { Observation, ObservationSubject } from '../shared/observation.js';
import { yearMonthOf, type YearMonth } from '../domain/local-date.js';
import { err, ok } from '../support/result.js';
import { GLOBAL_SCOPE, PART_KIND, type ChangePart } from './change-set.js';
import type { COMMAND_KIND } from './command-kind.js';
import type { Command, CommandContext } from './command.js';
import { FAILURE } from './failure.js';
import type { Planned } from './planner.js';

/**
 * Add an observation. Its month is the month of its date, so a locked month refuses it. The subject
 * is not checked against accounts: it may be an entry another module owns.
 * @param model - The model.
 * @param command - The add command.
 * @returns The plan.
 */
export function planAddObservation(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.addObservation }>,
): Planned {
  if (model.observations.some((observation) => observation.id === command.id)) {
    return err({ code: FAILURE.duplicateId });
  }
  const observation: Observation = {
    id: command.id,
    subject: command.subject,
    date: command.date,
    value: command.value,
    source: command.source,
    ...(command.note === undefined ? {} : { note: command.note }),
  };
  return ok({
    parts: [
      {
        kind: PART_KIND.observation,
        scope: GLOBAL_SCOPE,
        before: null,
        after: { index: model.observations.length, value: observation },
      },
    ],
    touchedMonths: [yearMonthOf(command.date)],
  });
}

/**
 * Remove an observation, unless a carried module may cite it (AD-2).
 * @param model - The model.
 * @param command - The remove command.
 * @param context - The carried modules.
 * @returns The plan.
 */
export function planRemoveObservation(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.removeObservation }>,
  context: CommandContext,
): Planned {
  const index = model.observations.findIndex((observation) => observation.id === command.id);
  const before = model.observations[index];
  if (before === undefined) {
    return err({ code: FAILURE.unknownObservation });
  }
  const modules = modulesMentioning(context.carriedModules, [before.id]);
  if (modules.length > 0) {
    return err({ code: FAILURE.referencedByModule, modules });
  }
  return ok({
    parts: [
      {
        kind: PART_KIND.observation,
        scope: GLOBAL_SCOPE,
        before: { index, value: before },
        after: null,
      },
    ],
    touchedMonths: [yearMonthOf(before.date)],
  });
}

/**
 * The parts that remove every observation of a subject, for a command that deletes it.
 * @param model - The model.
 * @param subject - What is being deleted.
 * @returns The observations' ids, the parts, highest position first, and the months they touch.
 */
export function removeObservationsOf(
  model: BudgetModel,
  subject: ObservationSubject,
): {
  readonly ids: readonly Observation['id'][];
  readonly parts: readonly ChangePart[];
  readonly months: readonly YearMonth[];
} {
  const found = model.observations
    .map((value, index) => ({ value, index }))
    .filter(({ value }) => value.subject === subject)
    .reverse();
  return {
    ids: found.map(({ value }) => value.id),
    parts: found.map(({ value, index }) => ({
      kind: PART_KIND.observation,
      scope: GLOBAL_SCOPE,
      before: { index, value },
      after: null,
    })),
    months: found.map(({ value }) => yearMonthOf(value.date)),
  };
}
