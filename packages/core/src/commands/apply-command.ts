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

import { isArchived, storedBalance, type Account } from '../shared/account.js';
import type { BudgetModel } from '../budget/model.js';
import type { ModuleFailureCode } from '../budget/module-command.js';
import { modulesMentioning } from '../file/carried-references.js';
import type { ModuleAccountChanges, ModuleAccountInput } from '../module-host/module-types.js';
import { modulesReferencing } from '../file/module-registry.js';
import { REFERENCEABLE_KIND } from '../shared/module-contract.js';
import { yearMonthOf, type YearMonth } from '../domain/local-date.js';
import { err, ok, type Result } from '../support/result.js';
import type { AccountParticipant, AccountPlan } from './account-participant.js';
import {
  GLOBAL_SCOPE,
  PART_KIND,
  applyChangeSet,
  type ChangePart,
  type ChangeSet,
} from './change-set.js';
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
import { activeModules, readableModules } from './module-state.js';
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
  return ok({
    model: applyChangeSet(model, planned.value, context.registry),
    changeSet: planned.value,
  });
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
 * Turn a command into a change set, or refuse it. A module's own commands need it to be active: what
 * they changed in a carried module would be lost at the next save.
 * @param model - The model.
 * @param command - The command.
 * @param context - Locked months, the registered modules and the carried ones.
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
  if (planner === undefined) {
    return err({ code: FAILURE.unknownModule });
  }
  const owner = context.registry.definitions.find((definition) =>
    Object.hasOwn(definition.planners, command.kind),
  );
  return owner === undefined || activeModules(model, context).includes(owner)
    ? planner(model, command, context)
    : err({ code: FAILURE.moduleNotActive, module: owner.name });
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
 * Ask each active module for its part in adding or editing an account, and refuse fields meant for
 * one that is not active, so they are never dropped unsaid.
 * @param model - The model.
 * @param context - The registered and the carried modules.
 * @param fields - What the command says of the account; a module's fields are under its name.
 * @param ask - Asks one module.
 * @returns The changes they add, in registration order, or the first refusal.
 */
function askModules(
  model: BudgetModel,
  context: CommandContext,
  fields: ModuleAccountInput | ModuleAccountChanges,
  ask: (participant: AccountParticipant) => AccountPlan,
): Result<readonly ChangePart[], SharedFailure | { readonly code: ModuleFailureCode }> {
  const active = activeModules(model, context);
  const given = new Map<string, unknown>(Object.entries(fields));
  const unasked = context.registry.definitions.find(
    (definition) => !active.includes(definition) && (given.get(definition.name) ?? null) !== null,
  );
  if (unasked !== undefined) {
    return err({ code: FAILURE.moduleNotActive, module: unasked.name });
  }
  const parts: ChangePart[] = [];
  for (const { accounts } of active) {
    const plan = accounts === undefined ? ok([]) : ask(accounts);
    if (!plan.ok) {
      return plan;
    }
    parts.push(...plan.value);
  }
  return ok(parts);
}

/**
 * @param model - The model.
 * @param id - An account.
 * @param context - The registered and the carried modules.
 * @returns The names of the modules that hold records of the account.
 */
function modulesHolding(
  model: BudgetModel,
  id: Account['id'],
  context: CommandContext,
): readonly string[] {
  return readableModules(context)
    .filter(({ accounts }) => accounts?.holdsRecords(model, id) === true)
    .map(({ name }) => name);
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
 * @param context - The registered modules, which add their own records of the account.
 * @returns The plan.
 */
function planAddAccount(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.addAccount }>,
  context: CommandContext,
): Planned<ModuleFailureCode> {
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
      scope: GLOBAL_SCOPE,
      before: null,
      after: { index: model.accounts.length, value: account },
    },
  ];
  const added = askModules(model, context, command, (module) =>
    module.add(model, account, command),
  );
  return added.ok ? changeSet([...parts, ...added.value]) : added;
}

/**
 * @param model - The model.
 * @param command - The update command.
 * @param context - The registered modules, which edit their own records of the account.
 * @returns The plan.
 */
function planUpdateAccount(
  model: BudgetModel,
  command: Extract<Command, { kind: typeof COMMAND_KIND.updateAccount }>,
  context: CommandContext,
): Planned<ModuleFailureCode> {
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
  // A carried module that mentions the account may hold transactions of it, which fix its type.
  const isTypeFixed = (): boolean =>
    modulesHolding(model, before.id, context).length > 0 ||
    modulesMentioning(context.carriedModules, [before.id]).length > 0;
  if (type !== before.type && isTypeFixed()) {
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
      scope: GLOBAL_SCOPE,
      before: { index, value: before },
      after: { index, value: after },
    },
  ];
  const edited = askModules(model, context, changes, (module) =>
    module.edit(model, after, changes),
  );
  return edited.ok ? changeSet([...parts, ...edited.value]) : edited;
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
        scope: GLOBAL_SCOPE,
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
 * @param context - The registered and the carried modules, which may hold the account's id.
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
  const holding = modulesHolding(model, before.id, context);
  if (holding.length > 0) {
    return err({ code: FAILURE.accountHeld, modules: holding });
  }
  const observations = removeObservationsOf(model, before.id);
  const readable = readableModules(context);
  const modules = [
    ...modulesMentioning(context.carriedModules, [before.id, ...observations.ids]),
    ...modulesReferencing(readable, model, REFERENCEABLE_KIND.account, before.id),
  ].sort();
  if (modules.length > 0) {
    return err({ code: FAILURE.referencedByModule, modules });
  }
  const parts: ChangePart[] = [
    { kind: PART_KIND.account, scope: GLOBAL_SCOPE, before: { index, value: before }, after: null },
  ];
  const removed = readable.flatMap(({ accounts }) => accounts?.remove(model, before.id) ?? []);
  return changeSet([...parts, ...removed, ...observations.parts], observations.months);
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
      scope: GLOBAL_SCOPE,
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
        scope: GLOBAL_SCOPE,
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
