// ------------------------------
// command.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The shared core's commands, the whole set of commands with the modules' own, and the context a
 * command runs in (AD-4). Every edit to the model is one of these.
 */

import type { Id } from '../domain/id.js';
import type { SetupStep } from '../budget/model.js';
import type { ModuleCommand, ModuleFailureCode } from '../budget/module-command.js';
import type { LocalDate, YearMonth } from '../domain/local-date.js';
import type { Money } from '../domain/money.js';
import type { AccountType } from '../shared/account.js';
import type { EnableChoice } from './account-participant.js';
import type { COMMAND_KIND } from './command-kind.js';
import type { SharedFailure } from './failure.js';
import type { ModuleAccountChanges, ModuleAccountInput } from '../module-host/module-types.js';
import type { ModuleRegistry } from '../file/module-registry.js';
import type { CarriedModules } from '../file/modules.js';
import type { ObservationSource, ObservationSubject } from '../shared/observation.js';

/** The edits to an account that `updateAccount` may make; omitted fields stay as they are. */
export interface AccountChanges extends ModuleAccountChanges {
  readonly name?: string;
  readonly type?: AccountType;
  readonly owners?: readonly Id<'Person'>[];
}

/** The commands on shared records: accounts, observations, modules and setup. */
export type CoreCommand =
  | {
      readonly kind: typeof COMMAND_KIND.addObservation;
      readonly id: Id<'Observation'>;
      readonly subject: ObservationSubject;
      readonly date: LocalDate;
      readonly value: Money;
      readonly source: ObservationSource;
      readonly note?: string;
    }
  | { readonly kind: typeof COMMAND_KIND.removeObservation; readonly id: Id<'Observation'> }
  | {
      readonly kind: typeof COMMAND_KIND.enableModule;
      readonly module: string;
      /** What the person chose about accounts the module has no defaults for. */
      readonly accounts?: readonly EnableChoice[];
    }
  | { readonly kind: typeof COMMAND_KIND.disableModule; readonly module: string }
  | { readonly kind: typeof COMMAND_KIND.completeSetupStep; readonly step: SetupStep }
  | ({
      readonly kind: typeof COMMAND_KIND.addAccount;
      readonly id: Id<'Account'>;
      readonly name: string;
      readonly type: AccountType;
      /** Empty or omitted means the household; two ids make a joint account. */
      readonly owners?: readonly Id<'Person'>[];
    } & ModuleAccountInput)
  | {
      readonly kind: typeof COMMAND_KIND.updateAccount;
      readonly id: Id<'Account'>;
      readonly changes: AccountChanges;
    }
  | {
      readonly kind: typeof COMMAND_KIND.archiveAccount;
      readonly id: Id<'Account'>;
      readonly on: LocalDate;
    }
  | {
      readonly kind: typeof COMMAND_KIND.unarchiveAccount;
      readonly id: Id<'Account'>;
      readonly on: LocalDate;
    }
  | { readonly kind: typeof COMMAND_KIND.deleteAccount; readonly id: Id<'Account'> }
  | {
      readonly kind: typeof COMMAND_KIND.setStartingBalance;
      readonly id: Id<'Account'>;
      /** What the person typed, or null to skip it (S1.5); the sign for owed amounts is applied here. */
      readonly entered: Money | null;
    }
  | {
      readonly kind: typeof COMMAND_KIND.dateStartingBalance;
      readonly id: Id<'Account'>;
      /** The day before the earliest imported row, set when the first import is confirmed. */
      readonly on: LocalDate;
    };

/**
 * Every change to the budget is one of these (AD-4). The caller supplies ids and dates, so the
 * same command on the same model always gives the same result.
 */
export type Command = CoreCommand | ModuleCommand;

/** One of the command kinds. */
export type CommandKind = Command['kind'];

/** Why a command was refused. None of them carries a name or an amount. */
export type CommandFailure = SharedFailure | { readonly code: ModuleFailureCode };

/** What a command needs to know that the model does not hold. */
export interface CommandContext {
  readonly lockedMonths: readonly YearMonth[];
  /** The modules of the open file this build cannot read: they take no part, but may hold ids. */
  readonly carriedModules: CarriedModules;
  /** The modules this build registers, which decide what can be switched on. */
  readonly registry: ModuleRegistry;
}
