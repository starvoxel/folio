// ------------------------------
// apply-command.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Applies a command to the budget model: validates it, plans the change set, checks locked months
 * and returns the new model with the change set that made it (AD-4).
 */

import { isArchived, storedBalance, type Account, type AccountType } from '../shared/account.js';
import {
  accountDefaults,
  TRANSFER_TREATMENT,
  type HouseholdAccount,
  type TransferTreatment,
} from '../modules/household/household-account.js';
import { hasTransactions } from '../modules/household/transaction.js';
import type { BudgetModel } from '../budget/model.js';
import { modulesReferencing } from '../file/module-registry.js';
import { REFERENCEABLE_KIND } from '../shared/module-contract.js';
import { yearMonthOf, type YearMonth } from '../domain/local-date.js';
import { err, ok, type Result } from '../support/result.js';
import { applyChangeSet, PART_KIND, type ChangePart, type ChangeSet } from './change-set.js';
import { COMMAND_KIND } from './command-kind.js';
import type {
  Command,
  CommandContext,
  CommandFailure,
  CommandKind,
  CoreCommand,
} from './command.js';
import { FAILURE, type SharedFailure } from './failure.js';
import type { Planned } from './planner.js';
import { checkLocks } from './lock-guard.js';
import { planDisableModule, planEnableModule } from './module-commands.js';
import { planCompleteSetupStep } from './setup-commands.js';
import {
  planAddObservation,
  planRemoveObservation,
  removeObservationsOf,
} from './observation-commands.js';

/** What a successful command gives back: the new model and the change set that made it. */
export interface CommandOutcome {
  readonly model: BudgetModel;
  readonly changeSet: ChangeSet;
}

const NO_MONTHS: readonly YearMonth[] = [];

/**
 * Run a command: plan it, check the lock guard, then apply it. The model is never changed in place.
 * @param model - The model to change.
 * @param command - The command.
 * @param context - Locked months and the registered modules.
 * @returns The new model and its change set, or why the command was refused.
 */
export function applyCommand(
  model: BudgetModel,
  command: Command,
  context: CommandContext,
): Result<CommandOutcome, CommandFailure> {
  const planned = plan(model, command, context);
  if (!planned.ok) {
    return planned;
  }
  const locked = checkLocks(planned.value, context.lockedMonths);
  if (!locked.ok) {
    return locked;
  }
  return ok({ model: applyChangeSet(model, planned.value), changeSet: planned.value });
}

/** The function that plans one kind of command. */
type Planner<K extends CommandKind> = (
  model: BudgetModel,
  command: Extract<Command, { kind: K }>,
  context: CommandContext,
) => Result<ChangeSet, CommandFailure>;

/** The shared core's commands and the function that plans each; a module registers its own. */
const CORE_PLANNERS: { readonly [K in CoreCommand['kind']]: Planner<K> } = {
  [COMMAND_KIND.addAccount]: planAddAccount,
  [COMMAND_KIND.updateAccount]: planUpdateAccount,
  [COMMAND_KIND.archiveAccount]: planArchive,
  [COMMAND_KIND.unarchiveAccount]: planArchive,
  [COMMAND_KIND.deleteAccount]: planDeleteAccount,
  [COMMAND_KIND.addObservation]: planAddObservation,
  [COMMAND_KIND.removeObservation]: planRemoveObservation,
  [COMMAND_KIND.setStartingBalance]: planSetStartingBalance,
  [COMMAND_KIND.dateStartingBalance]: planDateStartingBalance,
  [COMMAND_KIND.enableModule]: planEnableModule,
  [COMMAND_KIND.disableModule]: planDisableModule,
  [COMMAND_KIND.completeSetupStep]: planCompleteSetupStep,
};

/**
 * Turn a command into a change set, or refuse it.
 * @param model - The model.
 * @param command - The command.
 * @param context - Locked months and the registered modules.
 * @returns The change set or the refusal.
 */
// K ties the command to its planner; without it the map lookup does not typecheck.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
function plan<K extends CommandKind>(
  model: BudgetModel,
  command: Extract<Command, { kind: K }>,
  context: CommandContext,
): Result<ChangeSet, CommandFailure> {
  const planners: { readonly [P in CommandKind]?: Planner<P> } = {
    ...context.registry.planners,
    ...CORE_PLANNERS,
  };
  const planner = planners[command.kind];
  return planner === undefined
    ? err({ code: FAILURE.unknownModule })
    : planner(model, command, context);
}

/**
 * Wrap parts as a change set.
 * @param parts - The parts.
 * @param touchedMonths - The months the change touches.
 * @returns A successful plan.
 */
function changeSet(parts: readonly ChangePart[], touchedMonths = NO_MONTHS): Planned {
  return ok({ parts, touchedMonths });
}

/**
 * Settle the analysis flag and transfer treatment for a type, from what was asked and the defaults.
 * @param type - The account type.
 * @param asked - What the command carried, if anything.
 * @param asked.includeInAnalysis - The analysis flag.
 * @param asked.transferTreatment - The transfer treatment.
 * @returns The settings, or a refusal when an `other` account's choice is missing or contradicts.
 */
function settleTreatment(
  type: AccountType,
  asked: { includeInAnalysis?: boolean; transferTreatment?: TransferTreatment },
): Result<{ includeInAnalysis: boolean; transferTreatment: TransferTreatment }, SharedFailure> {
  const defaults = accountDefaults(type);
  const includeInAnalysis = asked.includeInAnalysis ?? defaults?.includeInAnalysis;
  if (includeInAnalysis === undefined) {
    return err({ code: FAILURE.choiceRequired });
  }
  if (includeInAnalysis) {
    return ok({ includeInAnalysis, transferTreatment: TRANSFER_TREATMENT.notApplicable });
  }
  const treatment = asked.transferTreatment ?? defaults?.transferTreatment;
  if (treatment === undefined || treatment === TRANSFER_TREATMENT.notApplicable) {
    return err({ code: FAILURE.choiceRequired });
  }
  return ok({ includeInAnalysis, transferTreatment: treatment });
}

/**
 * @param owners - The owners a command lists.
 * @returns True when no id is listed twice.
 */
function ownersAreDistinct(owners: readonly string[]): boolean {
  return new Set(owners).size === owners.length;
}

/**
 * @param model - The model.
 * @param command - The add command.
 * @returns The plan.
 */
function planAddAccount(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.addAccount }>,
): Planned {
  const name = command.name.trim();
  if (name === '') {
    return err({ code: FAILURE.nameEmpty });
  }
  if (model.accounts.some((account) => account.id === command.id)) {
    return err({ code: FAILURE.duplicateId });
  }
  const owners = command.owners ?? [];
  if (!ownersAreDistinct(owners)) {
    return err({ code: FAILURE.duplicateOwner });
  }
  const account: Account = {
    id: command.id,
    name,
    type: command.type,
    owners,
    archivePeriods: [],
    startingBalance: null,
  };
  const parts: ChangePart[] = [
    {
      kind: PART_KIND.account,
      scope: 'global',
      before: null,
      after: { index: model.accounts.length, value: account },
    },
  ];
  if (command.household !== null) {
    const settled = settleTreatment(command.type, command.household ?? {});
    if (!settled.ok) {
      return settled;
    }
    const settings: HouseholdAccount = {
      id: command.id,
      provider: command.household?.provider ?? null,
      ...settled.value,
      importOrder: null,
    };
    parts.push({
      kind: PART_KIND.householdAccount,
      scope: 'global',
      before: null,
      after: { index: model.householdAccounts.length, value: settings },
    });
  }
  return changeSet(parts);
}

/**
 * @param model - The model.
 * @param command - The update command.
 * @returns The plan.
 */
function planUpdateAccount(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.updateAccount }>,
): Planned {
  const index = model.accounts.findIndex((account) => account.id === command.id);
  const before = model.accounts[index];
  if (before === undefined) {
    return err({ code: FAILURE.unknownAccount });
  }
  if (isArchived(before)) {
    return err({ code: FAILURE.accountArchived });
  }
  const { changes } = command;
  const name = changes.name === undefined ? before.name : changes.name.trim();
  if (name === '') {
    return err({ code: FAILURE.nameEmpty });
  }
  const type = changes.type ?? before.type;
  if (type !== before.type && hasTransactions(model.transactions, before.id)) {
    return err({ code: FAILURE.typeLocked });
  }
  const owners = changes.owners ?? before.owners;
  if (!ownersAreDistinct(owners)) {
    return err({ code: FAILURE.duplicateOwner });
  }
  const after: Account = { ...before, name, type, owners };
  const parts: ChangePart[] = [
    {
      kind: PART_KIND.account,
      scope: 'global',
      before: { index, value: before },
      after: { index, value: after },
    },
  ];
  const settingsIndex = model.householdAccounts.findIndex((settings) => settings.id === before.id);
  const settingsBefore = model.householdAccounts[settingsIndex];
  if (settingsBefore === undefined) {
    return changes.household === undefined
      ? changeSet(parts)
      : err({ code: FAILURE.noHouseholdSettings });
  }
  const settled = settleTreatment(type, {
    includeInAnalysis: changes.household?.includeInAnalysis ?? settingsBefore.includeInAnalysis,
    transferTreatment: changes.household?.transferTreatment ?? settingsBefore.transferTreatment,
  });
  if (!settled.ok) {
    return settled;
  }
  parts.push({
    kind: PART_KIND.householdAccount,
    scope: 'global',
    before: { index: settingsIndex, value: settingsBefore },
    after: {
      index: settingsIndex,
      value: {
        ...settingsBefore,
        provider:
          changes.household?.provider === undefined
            ? settingsBefore.provider
            : changes.household.provider,
        ...settled.value,
      },
    },
  });
  return changeSet(parts);
}

/**
 * @param model - The model.
 * @param command - The archive or unarchive command.
 * @returns The plan.
 */
function planArchive(
  model: BudgetModel,
  command: Extract<
    Command,
    { kind: typeof COMMAND_KIND.archiveAccount | typeof COMMAND_KIND.unarchiveAccount }
  >,
): Planned {
  const index = model.accounts.findIndex((account) => account.id === command.id);
  const before = model.accounts[index];
  if (before === undefined) {
    return err({ code: FAILURE.unknownAccount });
  }
  const archived = isArchived(before);
  const lastPeriod = before.archivePeriods.at(-1);
  if (command.kind === COMMAND_KIND.archiveAccount) {
    if (archived) {
      return err({ code: FAILURE.alreadyArchived });
    }
    if (lastPeriod?.unarchivedOn != null && command.on < lastPeriod.unarchivedOn) {
      return err({ code: FAILURE.dateOutOfOrder });
    }
  } else if (!archived) {
    return err({ code: FAILURE.notArchived });
  } else if (lastPeriod !== undefined && command.on < lastPeriod.archivedFrom) {
    return err({ code: FAILURE.dateOutOfOrder });
  }
  const completed = before.archivePeriods.slice(0, archived ? -1 : undefined);
  const archivePeriods =
    command.kind === COMMAND_KIND.archiveAccount
      ? [...before.archivePeriods, { archivedFrom: command.on, unarchivedOn: null }]
      : [
          ...completed,
          { archivedFrom: lastPeriod?.archivedFrom ?? command.on, unarchivedOn: command.on },
        ];
  return changeSet(
    [
      {
        kind: PART_KIND.account,
        scope: 'global',
        before: { index, value: before },
        after: { index, value: { ...before, archivePeriods } },
      },
    ],
    [yearMonthOf(command.on)],
  );
}

/**
 * @param model - The model.
 * @param command - The delete command.
 * @param context - Which carried modules mention the account.
 * @returns The plan.
 */
function planDeleteAccount(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.deleteAccount }>,
  context: CommandContext,
): Planned {
  const index = model.accounts.findIndex((account) => account.id === command.id);
  const before = model.accounts[index];
  if (before === undefined) {
    return err({ code: FAILURE.unknownAccount });
  }
  if (hasTransactions(model.transactions, before.id)) {
    return err({ code: FAILURE.hasTransactions });
  }
  const modules = [
    ...new Set([
      ...context.modulesReferencing(before.id),
      ...modulesReferencing(
        context.registry,
        model.moduleParts,
        REFERENCEABLE_KIND.account,
        before.id,
      ),
    ]),
  ].sort();
  if (modules.length > 0) {
    return err({ code: FAILURE.referencedByModule, modules });
  }
  const parts: ChangePart[] = [
    { kind: PART_KIND.account, scope: 'global', before: { index, value: before }, after: null },
  ];
  const settingsIndex = model.householdAccounts.findIndex((settings) => settings.id === before.id);
  const settings = model.householdAccounts[settingsIndex];
  if (settings !== undefined) {
    parts.push({
      kind: PART_KIND.householdAccount,
      scope: 'global',
      before: { index: settingsIndex, value: settings },
      after: null,
    });
  }
  const observations = removeObservationsOf(model, before.id);
  return changeSet([...parts, ...observations.parts], observations.months);
}

/**
 * Find an account that may be edited.
 * @param model - The model.
 * @param id - The account.
 * @returns The account and its position, or a refusal when it is missing or archived.
 */
function editableAccount(
  model: BudgetModel,
  id: Account['id'],
): Result<{ readonly index: number; readonly account: Account }, SharedFailure> {
  const index = model.accounts.findIndex((candidate) => candidate.id === id);
  const account = model.accounts[index];
  if (account === undefined) {
    return err({ code: FAILURE.unknownAccount });
  }
  return isArchived(account) ? err({ code: FAILURE.accountArchived }) : ok({ index, account });
}

/**
 * Enter, change or skip an account's starting balance (S1.5). It can change only until the first
 * import has dated it.
 * @param model - The model.
 * @param command - The set command.
 * @returns The plan.
 */
function planSetStartingBalance(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.setStartingBalance }>,
): Planned {
  const found = editableAccount(model, command.id);
  if (!found.ok) {
    return found;
  }
  const { index, account } = found.value;
  if (account.startingBalance?.on != null) {
    return err({ code: FAILURE.startingBalanceDated });
  }
  const startingBalance =
    command.entered === null
      ? null
      : { amount: storedBalance(account.type, command.entered), on: null };
  return changeSet([
    {
      kind: PART_KIND.account,
      scope: 'global',
      before: { index, value: account },
      after: { index, value: { ...account, startingBalance } },
    },
  ]);
}

/**
 * Give the starting balance its date, when the first import is confirmed (S1.5).
 * @param model - The model.
 * @param command - The date command.
 * @returns The plan.
 */
function planDateStartingBalance(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.dateStartingBalance }>,
): Planned {
  const found = editableAccount(model, command.id);
  if (!found.ok) {
    return found;
  }
  const { index, account } = found.value;
  if (account.startingBalance === null) {
    return err({ code: FAILURE.noStartingBalance });
  }
  if (account.startingBalance.on !== null) {
    return err({ code: FAILURE.startingBalanceDated });
  }
  return changeSet(
    [
      {
        kind: PART_KIND.account,
        scope: 'global',
        before: { index, value: account },
        after: {
          index,
          value: { ...account, startingBalance: { ...account.startingBalance, on: command.on } },
        },
      },
    ],
    [yearMonthOf(command.on)],
  );
}
