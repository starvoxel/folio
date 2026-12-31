// ------------------------------
// changes.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The household module's kinds of change part: what each holds, and how it is applied and audited. */

import { recorded, unrecorded } from '../../commands/audited-entity.js';
import type { ModuleChangeHandlers } from '../../commands/change-handler.js';
import {
  replaceIn,
  type EntityChange,
  type GLOBAL_SCOPE,
  type PartScope,
} from '../../commands/change-set.js';
import type { YearMonth } from '../../domain/local-date.js';
import type { Money } from '../../domain/money.js';
import type { Category } from './category.js';
import type { HouseholdAccount, TransferTreatment } from './household-account.js';
import type { HouseholdPreferences } from './household-preferences.js';
import type { Rule } from './rules/rule.js';
import type { Transaction } from './transaction.js';
import {
  TRANSFER_DECISION,
  type TransferDecision,
  type TransferDestination,
} from './transfer-decision.js';

/** The kinds of the module's change parts. */
export const HOUSEHOLD_CHANGE = {
  householdAccount: 'householdAccount',
  householdPreferences: 'householdPreferences',
  category: 'category',
  rule: 'rule',
  transaction: 'transaction',
  transferDecision: 'transferDecision',
} as const;

/** What each kind holds. Transactions and transfer decisions have a month; the others are global. */
export interface HouseholdChanges {
  readonly householdAccount: {
    readonly scope: typeof GLOBAL_SCOPE;
  } & EntityChange<HouseholdAccount>;
  readonly householdPreferences: {
    readonly scope: typeof GLOBAL_SCOPE;
    readonly before: HouseholdPreferences;
    readonly after: HouseholdPreferences;
  };
  readonly category: { readonly scope: typeof GLOBAL_SCOPE } & EntityChange<Category>;
  readonly rule: { readonly scope: typeof GLOBAL_SCOPE } & EntityChange<Rule>;
  readonly transaction: {
    readonly scope: YearMonth;
    /** The month a pending transaction's date moves to, which undo cannot split (AD-5). */
    readonly otherMonth?: YearMonth | null;
  } & EntityChange<Transaction>;
  readonly transferDecision: {
    readonly scope: PartScope;
    /** The second month of a pair whose lines are in two months, which undo cannot split (AD-5). */
    readonly otherMonth: YearMonth | null;
  } & EntityChange<TransferDecision>;
}

/** The money-relevant fields the module's records keep in the audit log (AD-10). */
export interface HouseholdAuditFields {
  readonly amount?: Money;
  readonly categories?: readonly (string | null)[];
  readonly fraud?: boolean;
  readonly pending?: boolean;
  readonly includeInAnalysis?: boolean;
  readonly transferTreatment?: TransferTreatment;
  readonly transfer?: TransferDecision['kind'];
  readonly transferTo?: TransferDestination['kind'];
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
  [HOUSEHOLD_CHANGE.householdPreferences]: {
    apply: (model, part) => ({ ...model, householdPreferences: part.after }),
    audit: unrecorded,
  },
  [HOUSEHOLD_CHANGE.category]: {
    apply: (model, part) => ({ ...model, categories: replaceIn(model.categories, part) }),
    audit: (part) => recorded(part, () => null),
  },
  [HOUSEHOLD_CHANGE.rule]: {
    apply: (model, part) => ({ ...model, rules: replaceIn(model.rules, part) }),
    // Its conditions can name a merchant, so the log keeps only which rule changed.
    audit: (part) => recorded(part, () => null),
  },
  [HOUSEHOLD_CHANGE.transaction]: {
    apply: (model, part) => ({ ...model, transactions: replaceIn(model.transactions, part) }),
    audit: (part) =>
      recorded(part, (transaction) => ({
        amount: transaction.amount,
        categories: transaction.lines.map((line) => line.categoryId),
        fraud: transaction.fraud !== null,
        pending: transaction.pending,
      })),
  },
  [HOUSEHOLD_CHANGE.transferDecision]: {
    apply: (model, part) => ({ ...model, transfers: replaceIn(model.transfers, part) }),
    audit: (part) =>
      recorded(part, (decision) => ({
        transfer: decision.kind,
        ...(decision.kind === TRANSFER_DECISION.markedOut
          ? { transferTo: decision.destination.kind }
          : {}),
      })),
  },
};
