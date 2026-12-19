// ------------------------------
// command.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The commands that edit the budget, their failure codes and the context a command runs in (AD-4).
 * Every edit to the model is one of these.
 */

import type { Id } from '../domain/id.js';
import type { SetupStep } from '../budget/model.js';
import type { LocalDate, YearMonth } from '../domain/local-date.js';
import type { Money } from '../domain/money.js';
import type { AccountType } from '../shared/account.js';
import type { TransferTreatment } from '../modules/household/household-account.js';
import type { Category } from '../modules/household/category.js';
import type { ModuleRegistry } from '../file/module-registry.js';
import type { Observation, ObservationSource, ObservationSubject } from '../shared/observation.js';
import type { Transaction } from '../modules/household/transaction.js';

/** The kind of every command. */
export const COMMAND_KIND = {
  addAccount: 'addAccount',
  updateAccount: 'updateAccount',
  archiveAccount: 'archiveAccount',
  unarchiveAccount: 'unarchiveAccount',
  deleteAccount: 'deleteAccount',
  addCategory: 'addCategory',
  renameCategory: 'renameCategory',
  removeCategory: 'removeCategory',
  setStartingBalance: 'setStartingBalance',
  dateStartingBalance: 'dateStartingBalance',
  applyTemplate: 'applyTemplate',
  enableModule: 'enableModule',
  disableModule: 'disableModule',
  completeSetupStep: 'completeSetupStep',
  addObservation: 'addObservation',
  removeObservation: 'removeObservation',
  confirmImport: 'confirmImport',
  dismissSuspicious: 'dismissSuspicious',
  confirmFraud: 'confirmFraud',
} as const;

/** One of the command kinds. */
export type CommandKind = (typeof COMMAND_KIND)[keyof typeof COMMAND_KIND];

/** Why a command can be refused. */
export const FAILURE = {
  monthLocked: 'monthLocked',
  nameEmpty: 'nameEmpty',
  choiceRequired: 'choiceRequired',
  duplicateId: 'duplicateId',
  unknownAccount: 'unknownAccount',
  unknownCategory: 'unknownCategory',
  typeLocked: 'typeLocked',
  hasTransactions: 'hasTransactions',
  accountArchived: 'accountArchived',
  alreadyArchived: 'alreadyArchived',
  notArchived: 'notArchived',
  dateOutOfOrder: 'dateOutOfOrder',
  incomeProtected: 'incomeProtected',
  invalidParent: 'invalidParent',
  startingBalanceDated: 'startingBalanceDated',
  noStartingBalance: 'noStartingBalance',
  categoryInUse: 'categoryInUse',
  referencedByModule: 'referencedByModule',
  noHouseholdSettings: 'noHouseholdSettings',
  unknownObservation: 'unknownObservation',
  duplicateOwner: 'duplicateOwner',
  unknownModule: 'unknownModule',
  alreadyEnabled: 'alreadyEnabled',
  notEnabled: 'notEnabled',
  setupStepDone: 'setupStepDone',
  unknownTransaction: 'unknownTransaction',
  notSuspicious: 'notSuspicious',
  alreadyFraud: 'alreadyFraud',
  noteEmpty: 'noteEmpty',
} as const;

/** What the household module is told about an account; omitted fields take the type's defaults. */
export interface HouseholdAccountInput {
  readonly provider?: string | null;
  /** Required for `other`, which has no default (S1.4). */
  readonly includeInAnalysis?: boolean;
  readonly transferTreatment?: TransferTreatment;
}

/** The edits to an account that `updateAccount` may make; omitted fields stay as they are. */
export interface AccountChanges {
  readonly name?: string;
  readonly type?: AccountType;
  readonly owners?: readonly Id<'Person'>[];
  /** Only for an account that has household settings. */
  readonly household?: HouseholdAccountInput;
}

/**
 * Every change to the budget is one of these (AD-4). The caller supplies ids and dates, so the
 * same command on the same model always gives the same result.
 */
export type Command =
  | {
      /** Built from an `ImportDraft` by `confirmImportCommand`, so it adds what the preview showed. */
      readonly kind: typeof COMMAND_KIND.confirmImport;
      readonly accountId: Id<'Account'>;
      readonly transactions: readonly Transaction[];
      /** The file's balance column as imported observations of the account (I1.17). */
      readonly knownBalances: readonly Observation[];
    }
  | { readonly kind: typeof COMMAND_KIND.dismissSuspicious; readonly id: Id<'Transaction'> }
  | {
      readonly kind: typeof COMMAND_KIND.confirmFraud;
      readonly id: Id<'Transaction'>;
      /** Required (I1.22); kept in the file only, never in a log or the audit log. */
      readonly note: string;
    }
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
  | { readonly kind: typeof COMMAND_KIND.enableModule; readonly module: string }
  | { readonly kind: typeof COMMAND_KIND.disableModule; readonly module: string }
  | { readonly kind: typeof COMMAND_KIND.completeSetupStep; readonly step: SetupStep }
  | {
      readonly kind: typeof COMMAND_KIND.addAccount;
      readonly id: Id<'Account'>;
      readonly name: string;
      readonly type: AccountType;
      /** Empty or omitted means the household; two ids make a joint account. */
      readonly owners?: readonly Id<'Person'>[];
      /** Omitted: household settings from the type's defaults. Null: none, for a file without Household. */
      readonly household?: HouseholdAccountInput | null;
    }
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
      readonly kind: typeof COMMAND_KIND.addCategory;
      readonly id: Id<'Category'>;
      readonly name: string;
      readonly parentId: Id<'Category'> | null;
    }
  | {
      readonly kind: typeof COMMAND_KIND.renameCategory;
      readonly id: Id<'Category'>;
      readonly name: string;
    }
  | { readonly kind: typeof COMMAND_KIND.removeCategory; readonly id: Id<'Category'> }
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
    }
  | {
      readonly kind: typeof COMMAND_KIND.applyTemplate;
      /** The whole category set, Income first or anywhere in it; it replaces the current one. */
      readonly categories: readonly Category[];
    };

/** What a command needs to know that the model does not hold. */
export interface CommandContext {
  readonly lockedMonths: readonly YearMonth[];
  /** Whether an account has transactions the model does not hold; the model's own are checked too. */
  readonly accountHasTransactions: (accountId: Id<'Account'>) => boolean;
  /** The names of the carried modules whose data mentions an account; a delete is refused while any do. */
  readonly modulesReferencing: (accountId: Id<'Account'>) => readonly string[];
  /** The modules this build registers, which decide what can be switched on. */
  readonly registry: ModuleRegistry;
}

/** The refusal codes that say nothing more than the code. */
export type PlainFailureCode = Exclude<
  (typeof FAILURE)[keyof typeof FAILURE],
  typeof FAILURE.monthLocked | typeof FAILURE.referencedByModule
>;

/** Why a command was refused. None of them carries a name or an amount. */
export type CommandFailure =
  | {
      readonly code: typeof FAILURE.monthLocked;
      readonly months: readonly YearMonth[];
    }
  | {
      readonly code: typeof FAILURE.referencedByModule;
      /** Which carried modules refer to the account, by name. */
      readonly modules: readonly string[];
    }
  | { readonly code: PlainFailureCode };
