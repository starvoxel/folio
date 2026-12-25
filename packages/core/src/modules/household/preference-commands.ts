// ------------------------------
// preference-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The commands on the household's preferences, with their refusal codes and planners. */

import { GLOBAL_SCOPE } from '../../commands/change-set.js';
import type { BudgetModel } from '../../budget/model.js';
import type { Planned, Planners } from '../../commands/planner.js';
import { err, ok } from '../../support/result.js';
import { isTransferWindow } from './household-preferences.js';
import { HOUSEHOLD_CHANGE } from './changes.js';

/** The kinds of the preference commands. */
export const PREFERENCE_COMMAND = { setTransferWindow: 'setTransferWindow' } as const;

/** Why only a preference command can be refused. */
export const PREFERENCE_FAILURE = { transferWindowOutOfRange: 'transferWindowOutOfRange' } as const;

/** One of the values of `PREFERENCE_FAILURE`. */
export type PreferenceFailureCode = (typeof PREFERENCE_FAILURE)[keyof typeof PREFERENCE_FAILURE];

/** The commands on the household's preferences. */
export interface PreferenceCommand {
  readonly kind: typeof PREFERENCE_COMMAND.setTransferWindow;
  /** A whole number of days, 0 to `MAX_TRANSFER_WINDOW_DAYS`. */
  readonly days: number;
}

/** The function that plans each preference command. */
export const PREFERENCE_PLANNERS: Planners<PreferenceCommand, PreferenceFailureCode> = {
  [PREFERENCE_COMMAND.setTransferWindow]: planSetTransferWindow,
};

/**
 * Change the transfer window. Suggestions are derived, so only the next run changes and no stored
 * decision does.
 * @param model - The model.
 * @param command - The command.
 * @returns The plan.
 */
function planSetTransferWindow(
  model: BudgetModel,
  command: PreferenceCommand,
): Planned<PreferenceFailureCode> {
  if (!isTransferWindow(command.days)) {
    return err({ code: PREFERENCE_FAILURE.transferWindowOutOfRange });
  }
  const before = model.householdPreferences;
  return ok({
    parts: [
      {
        kind: HOUSEHOLD_CHANGE.householdPreferences,
        scope: GLOBAL_SCOPE,
        before,
        after: { ...before, transferWindowDays: command.days },
      },
    ],
    touchedMonths: [],
  });
}
