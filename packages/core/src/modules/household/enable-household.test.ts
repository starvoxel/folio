// ------------------------------
// enable-household.test.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { contextWith, refusal, run } from '#tests/support/run-command.js';
import { createBudget } from '../../budget/create-budget.js';
import { applyCommand } from '../../commands/apply-command.js';
import { applyChangeSet, invertChangeSet } from '../../commands/change-set.js';
import { COMMAND_KIND } from '../../commands/command-kind.js';
import type { EnableChoice } from '../../commands/account-participant.js';
import type { Command } from '../../commands/command.js';
import { FAILURE } from '../../commands/failure.js';
import { fixedClock } from '../../domain/clock.js';
import { id } from '../../domain/id.js';
import { localDate } from '../../domain/local-date.js';
import type { AccountType } from '../../shared/account.js';
import { SHIPPED_REGISTRY } from '../../startup.js';
import { ACCOUNT_SETTINGS_FAILURE, type HouseholdAccountInput } from './account-settings.js';
import { profilesOf } from './import/bundled-profiles.js';
import { importAccounts } from './import/import-account.js';
import { HOUSEHOLD_MODULE } from './module-name.js';

const TYPES: readonly AccountType[] = ['chequing', 'other', 'savings', 'creditCard'];
const idOf = (type: AccountType) =>
  id<'Account'>(`aaaaaaaa-0000-4000-8000-${String(TYPES.indexOf(type) + 1).padStart(12, '0')}`);

const NETWORTH_MODULE = 'networth';

/** A budget that had an account of each type before Household was switched on. */
const late = TYPES.reduce(
  (model, type) => run(model, { kind: COMMAND_KIND.addAccount, id: idOf(type), name: type, type }),
  createBudget('Plan', fixedClock(localDate('2027-01-01')), SHIPPED_REGISTRY, [NETWORTH_MODULE]),
);

/**
 * @param household - What was chosen for the account of type Other, if anything.
 * @returns The command that switches Household on.
 */
function enable(household?: HouseholdAccountInput | null): Command {
  const on = { kind: COMMAND_KIND.enableModule, module: HOUSEHOLD_MODULE } as const;
  return household === undefined ? on : { ...on, accounts: [{ id: idOf('other'), household }] };
}

describe('enableHousehold', () => {
  describe('accountsAddedWhileItWasOff', () => {
    it('getTheirDefaultsExceptOtherWhichNeedsAChoice', () => {
      const model = run(late, enable());
      expect(model.householdAccounts.map((settings) => settings.id)).toEqual(
        TYPES.filter((type) => type !== 'other').map(idOf),
      );
    });

    it('canBeImportedInto', () => {
      const model = run(late, enable({ includeInAnalysis: true }));
      const profiles = profilesOf(model.householdPreferences);
      expect(importAccounts(model, profiles).map(({ account }) => account.type)).toEqual(TYPES);
    });
  });

  describe('switchedOnWithAndWithoutAChoice', () => {
    it('isOneChangeThatInvertsExactly', () => {
      for (const command of [enable(), enable({ includeInAnalysis: true })]) {
        const outcome = applyCommand(late, command, contextWith());
        const undone = outcome.ok
          ? applyChangeSet(
              outcome.value.model,
              invertChangeSet(outcome.value.changeSet),
              SHIPPED_REGISTRY,
            )
          : null;
        expect(undone).toEqual(late);
      }
    });
  });

  describe('aChoiceNothingCanTake', () => {
    it('isRefusedInsteadOfDropped', () => {
      expect(refusal(late, enable({ includeInAnalysis: false }))).toEqual({
        code: ACCOUNT_SETTINGS_FAILURE.choiceRequired,
      });
      const settings = { household: { includeInAnalysis: true } };
      const choosing = (accounts: readonly EnableChoice[], module = HOUSEHOLD_MODULE): Command => ({
        kind: COMMAND_KIND.enableModule,
        module,
        accounts,
      });
      const other = { id: idOf('other'), ...settings };
      const unknown = id<'Account'>('ffffffff-0000-4000-8000-000000000001');
      expect(refusal(late, choosing([{ ...settings, id: unknown }]))).toEqual({
        code: FAILURE.unknownAccount,
      });
      expect(refusal(late, choosing([other, other]))).toEqual({ code: FAILURE.unusableChoice });
      const bare = run(late, { kind: COMMAND_KIND.disableModule, module: NETWORTH_MODULE });
      expect(refusal(bare, choosing([other], NETWORTH_MODULE))).toEqual({
        code: FAILURE.unusableChoice,
      });
    });

    it('isRefusedWhenTheAccountHasSettingsOrIsToHaveNone', () => {
      const code = ACCOUNT_SETTINGS_FAILURE.choiceNotNeeded;
      const on = run(late, enable({ includeInAnalysis: true }));
      const off = run(on, { kind: COMMAND_KIND.disableModule, module: HOUSEHOLD_MODULE });
      expect(refusal(off, enable({ includeInAnalysis: true }))).toEqual({ code });
      expect(refusal(late, enable(null))).toEqual({ code });
    });
  });
});
