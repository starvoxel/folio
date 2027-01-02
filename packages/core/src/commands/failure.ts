// ------------------------------
// failure.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The refusal codes any command can give, and the refusals they make. A module adds its own codes. */

import type { YearMonth } from '../domain/local-date.js';

/** Why any command can be refused; a module keeps the codes only its own commands give. */
export const FAILURE = {
  monthLocked: 'monthLocked',
  nameEmpty: 'nameEmpty',
  duplicateId: 'duplicateId',
  unknownAccount: 'unknownAccount',
  typeLocked: 'typeLocked',
  accountHeld: 'accountHeld',
  accountArchived: 'accountArchived',
  alreadyArchived: 'alreadyArchived',
  notArchived: 'notArchived',
  dateOutOfOrder: 'dateOutOfOrder',
  startingBalanceDated: 'startingBalanceDated',
  noStartingBalance: 'noStartingBalance',
  referencedByModule: 'referencedByModule',
  unknownObservation: 'unknownObservation',
  duplicateOwner: 'duplicateOwner',
  unknownModule: 'unknownModule',
  moduleNotActive: 'moduleNotActive',
  moduleCarried: 'moduleCarried',
  alreadyEnabled: 'alreadyEnabled',
  notEnabled: 'notEnabled',
  unusableChoice: 'unusableChoice',
  setupStepDone: 'setupStepDone',
  setupStepNotAName: 'setupStepNotAName',
} as const;

/** The refusal codes that say nothing more than the code. */
export type PlainFailureCode = Exclude<
  (typeof FAILURE)[keyof typeof FAILURE],
  | typeof FAILURE.monthLocked
  | typeof FAILURE.accountHeld
  | typeof FAILURE.referencedByModule
  | ModuleStateFailure['code']
>;

/** A refusal because of a module's state: its commands while it is not active, or switching it on. */
export interface ModuleStateFailure {
  readonly code: typeof FAILURE.moduleNotActive | typeof FAILURE.moduleCarried;
  readonly module: string;
}

/** Why a command was refused with a shared code. None of them carries a name or an amount. */
export type SharedFailure =
  | {
      readonly code: typeof FAILURE.monthLocked;
      readonly months: readonly YearMonth[];
    }
  | {
      /** Modules hold records of the account, such as its transactions. */
      readonly code: typeof FAILURE.accountHeld;
      readonly modules: readonly string[];
    }
  | {
      readonly code: typeof FAILURE.referencedByModule;
      /** Which modules refer to the record, by name. */
      readonly modules: readonly string[];
    }
  | ModuleStateFailure
  | { readonly code: PlainFailureCode };
