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
  choiceRequired: 'choiceRequired',
  duplicateId: 'duplicateId',
  unknownAccount: 'unknownAccount',
  typeLocked: 'typeLocked',
  hasTransactions: 'hasTransactions',
  accountArchived: 'accountArchived',
  alreadyArchived: 'alreadyArchived',
  notArchived: 'notArchived',
  dateOutOfOrder: 'dateOutOfOrder',
  startingBalanceDated: 'startingBalanceDated',
  noStartingBalance: 'noStartingBalance',
  referencedByModule: 'referencedByModule',
  noHouseholdSettings: 'noHouseholdSettings',
  unknownObservation: 'unknownObservation',
  duplicateOwner: 'duplicateOwner',
  unknownModule: 'unknownModule',
  alreadyEnabled: 'alreadyEnabled',
  notEnabled: 'notEnabled',
  setupStepDone: 'setupStepDone',
} as const;

/** The refusal codes that say nothing more than the code. */
export type PlainFailureCode = Exclude<
  (typeof FAILURE)[keyof typeof FAILURE],
  typeof FAILURE.monthLocked | typeof FAILURE.referencedByModule
>;

/** Why a command was refused with a shared code. None of them carries a name or an amount. */
export type SharedFailure =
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
