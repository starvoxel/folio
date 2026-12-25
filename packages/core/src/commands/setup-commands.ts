// ------------------------------
// setup-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Plans the commands that record how far setup has got, so closing the setup dialog early keeps
 * the finished steps in the file (S1.11).
 */

import type { BudgetModel } from '../budget/model.js';
import { MODULE_NAME_PATTERN } from '../file/manifest.js';
import { err, ok, type Result } from '../support/result.js';
import { GLOBAL_SCOPE, PART_KIND, type ChangeSet } from './change-set.js';
import type { COMMAND_KIND } from './command-kind.js';
import type { Command, CommandFailure } from './command.js';
import { FAILURE } from './failure.js';

/**
 * Record that a setup step is done, so the screens that finish an unfinished step can tell (S1.11).
 * @param model - The model.
 * @param command - The command.
 * @returns The plan, or a refusal when the step is already recorded or a file could not hold it.
 */
export function planCompleteSetupStep(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.completeSetupStep }>,
): Result<ChangeSet, CommandFailure> {
  if (!MODULE_NAME_PATTERN.test(command.step)) {
    return err({ code: FAILURE.setupStepNotAName });
  }
  const done = model.settings.setup.completedSteps;
  if (done.includes(command.step)) {
    return err({ code: FAILURE.setupStepDone });
  }
  return ok({
    parts: [
      {
        kind: PART_KIND.setupProgress,
        scope: GLOBAL_SCOPE,
        before: done,
        after: [...done, command.step],
      },
    ],
    touchedMonths: [],
  });
}
