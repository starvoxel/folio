// ------------------------------
// changes.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The household module's kinds of change part: what each holds, and how it is applied and audited. */

import { recorded } from '../../commands/audited-entity.js';
import type { ModuleChangeHandlers } from '../../commands/change-handler.js';
import { replaceIn, type EntityChange } from '../../commands/change-set.js';
import type { YearMonth } from '../../domain/local-date.js';
import type { Money } from '../../domain/money.js';
import type { Category } from './category.js';
import type { HouseholdAccount, TransferTreatment } from './household-account.js';
import type { Transaction } from './transaction.js';

/** The kinds of the module's change parts. */
export const HOUSEHOLD_CHANGE = {
  householdAccount: 'householdAccount',
  category: 'category',
  transaction: 'transaction',
} as const;

/** What each kind holds. Categories and account settings are global; a transaction has a month. */
export interface HouseholdChanges {
  readonly householdAccount: { readonly scope: 'global' } & EntityChange<HouseholdAccount>;
  readonly category: { readonly scope: 'global' } & EntityChange<Category>;
  readonly transaction: { readonly scope: YearMonth } & EntityChange<Transaction>;
}

/** The money-relevant fields the module's records keep in the audit log (AD-10). */
export interface HouseholdAuditFields {
  readonly amount?: Money;
  readonly categories?: readonly (string | null)[];
  readonly fraud?: boolean;
  readonly includeInAnalysis?: boolean;
  readonly transferTreatment?: TransferTreatment;
}

/** How each kind is applied and what the audit log keeps of it. */
export const HOUSEHOLD_CHANGES: Pick<ModuleChangeHandlers, keyof HouseholdChanges> = {
  [HOUSEHOLD_CHANGE.householdAccount]: {
    apply: (model, part) => ({
      ...model,
      householdAccounts: replaceIn(model.householdAccounts, part),
    }),
    audit: (part) =>
      recorded(part, (settings) => ({
        includeInAnalysis: settings.includeInAnalysis,
        transferTreatment: settings.transferTreatment,
      })),
  },
  [HOUSEHOLD_CHANGE.category]: {
    apply: (model, part) => ({ ...model, categories: replaceIn(model.categories, part) }),
    audit: (part) => recorded(part, () => null),
  },
  [HOUSEHOLD_CHANGE.transaction]: {
    apply: (model, part) => ({ ...model, transactions: replaceIn(model.transactions, part) }),
    audit: (part) =>
      recorded(part, (transaction) => ({
        amount: transaction.amount,
        categories: transaction.lines.map((line) => line.categoryId),
        fraud: transaction.fraud !== null,
      })),
  },
};
