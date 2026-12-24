// ------------------------------
// change-set.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The change set a command produces, as before and after states per entity, with apply and invert so
 * undo and redo need no per-command code.
 */

import type { YearMonth } from '../domain/local-date.js';
import type { Account } from '../shared/account.js';
import type { BudgetModel, SetupStep } from '../budget/model.js';
import type { Category } from '../modules/household/category.js';
import type { HouseholdAccount } from '../modules/household/household-account.js';
import type { HouseholdPreferences } from '../modules/household/household-preferences.js';
import type { Transaction } from '../modules/household/transaction.js';
import type { TransferDecision } from '../modules/household/transfer-decision.js';
import type { Observation } from '../shared/observation.js';

/** An entity and its position in its list, so an undo puts it back where it was. */
export interface Placed<T> {
  readonly index: number;
  readonly value: T;
}

/** What one entity looked like before and after a change; null means it did not exist. */
export interface EntityChange<T> {
  readonly before: Placed<T> | null;
  readonly after: Placed<T> | null;
}

/** The kind of every part of a change set. */
export const PART_KIND = {
  account: 'account',
  householdAccount: 'householdAccount',
  householdPreferences: 'householdPreferences',
  observation: 'observation',
  enabledModules: 'enabledModules',
  setupProgress: 'setupProgress',
  modulePart: 'modulePart',
  category: 'category',
  transaction: 'transaction',
  transferDecision: 'transferDecision',
} as const;

/** What a part belongs to (AD-5): a month, or `global` for records no month owns. */
export type PartScope = 'global' | YearMonth;

/**
 * One part of a change set. Accounts and categories are global (AD-5); a transaction belongs to its
 * date's month, and an observation may.
 */
export type ChangePart =
  | ({
      readonly kind: typeof PART_KIND.account;
      /** A month only for the starting balance date an import sets, which stays with its rows. */
      readonly scope: PartScope;
    } & EntityChange<Account>)
  | ({
      readonly kind: typeof PART_KIND.householdAccount;
      readonly scope: 'global';
    } & EntityChange<HouseholdAccount>)
  | ({
      readonly kind: typeof PART_KIND.observation;
      readonly scope: PartScope;
    } & EntityChange<Observation>)
  | ({
      readonly kind: typeof PART_KIND.transaction;
      readonly scope: YearMonth;
    } & EntityChange<Transaction>)
  | ({
      readonly kind: typeof PART_KIND.transferDecision;
      readonly scope: PartScope;
      /** The second month of a pair whose lines are in two months, which undo cannot split (AD-5). */
      readonly otherMonth: YearMonth | null;
    } & EntityChange<TransferDecision>)
  | {
      readonly kind: typeof PART_KIND.householdPreferences;
      readonly scope: 'global';
      readonly before: HouseholdPreferences;
      readonly after: HouseholdPreferences;
    }
  | {
      readonly kind: typeof PART_KIND.enabledModules;
      readonly scope: 'global';
      readonly before: readonly string[];
      readonly after: readonly string[];
    }
  | {
      readonly kind: typeof PART_KIND.setupProgress;
      readonly scope: 'global';
      readonly before: readonly SetupStep[];
      readonly after: readonly SetupStep[];
    }
  | {
      readonly kind: typeof PART_KIND.modulePart;
      readonly scope: 'global';
      /** The part's name. */
      readonly name: string;
      readonly before: { readonly value: unknown } | null;
      readonly after: { readonly value: unknown } | null;
    }
  | ({
      readonly kind: typeof PART_KIND.category;
      readonly scope: 'global';
    } & EntityChange<Category>);

/** The kinds of part. */
type PartKind = ChangePart['kind'];

/** One part of a given kind. */
type PartOf<K extends PartKind> = Extract<ChangePart, { readonly kind: K }>;

/** What one command did: its parts, and the months it touches for the lock guard (AD-4). */
export interface ChangeSet {
  readonly parts: readonly ChangePart[];
  readonly touchedMonths: readonly YearMonth[];
}

/**
 * Take an entity out of a list, then put a placed one in.
 * @param list - The list.
 * @param change - The before and after of one entity.
 * @returns A new list.
 */
function replaceIn<T extends { readonly id: string }>(
  list: readonly T[],
  change: EntityChange<T>,
): readonly T[] {
  const without =
    change.before === null ? list : list.filter((item) => item.id !== change.before?.value.id);
  if (change.after === null) {
    return without;
  }
  return [
    ...without.slice(0, change.after.index),
    change.after.value,
    ...without.slice(change.after.index),
  ];
}

/** How each kind of part changes the model: the list it lives in is the only difference. */
const APPLY: { readonly [K in PartKind]: (model: BudgetModel, part: PartOf<K>) => BudgetModel } = {
  [PART_KIND.account]: (model, part) => ({ ...model, accounts: replaceIn(model.accounts, part) }),
  [PART_KIND.householdAccount]: (model, part) => ({
    ...model,
    householdAccounts: replaceIn(model.householdAccounts, part),
  }),
  [PART_KIND.householdPreferences]: (model, part) => ({
    ...model,
    householdPreferences: part.after,
  }),
  [PART_KIND.observation]: (model, part) => ({
    ...model,
    observations: replaceIn(model.observations, part),
  }),
  [PART_KIND.category]: (model, part) => ({
    ...model,
    categories: replaceIn(model.categories, part),
  }),
  [PART_KIND.transaction]: (model, part) => ({
    ...model,
    transactions: replaceIn(model.transactions, part),
  }),
  [PART_KIND.transferDecision]: (model, part) => ({
    ...model,
    transfers: replaceIn(model.transfers, part),
  }),
  [PART_KIND.enabledModules]: (model, part) => ({
    ...model,
    settings: { ...model.settings, enabledModules: part.after },
  }),
  [PART_KIND.setupProgress]: (model, part) => ({
    ...model,
    settings: { ...model.settings, setup: { completedSteps: part.after } },
  }),
  [PART_KIND.modulePart]: (model, part) => {
    const rest = Object.fromEntries(
      Object.entries(model.moduleParts).filter(([name]) => name !== part.name),
    );
    return {
      ...model,
      moduleParts: part.after === null ? rest : { ...rest, [part.name]: part.after.value },
    };
  },
};

/** How each kind of part is swapped for its inverse. */
const INVERT: { readonly [K in PartKind]: (part: PartOf<K>) => PartOf<K> } = {
  [PART_KIND.account]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.householdAccount]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.householdPreferences]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.observation]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.category]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.transaction]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.transferDecision]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.enabledModules]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.setupProgress]: (part) => ({ ...part, before: part.after, after: part.before }),
  [PART_KIND.modulePart]: (part) => ({ ...part, before: part.after, after: part.before }),
};

/**
 * Apply a change set to a model. It does not check anything; `applyCommand` does that first.
 * @param model - The model.
 * @param changeSet - The change set.
 * @returns The new model.
 */
export function applyChangeSet(model: BudgetModel, changeSet: ChangeSet): BudgetModel {
  return changeSet.parts.reduce<BudgetModel>((next, part) => applyPart(next, part), model);
}

/**
 * @param model - The model.
 * @param part - One part.
 * @returns The model with that part applied.
 */
function applyPart<K extends PartKind>(model: BudgetModel, part: PartOf<K>): BudgetModel {
  return APPLY[part.kind](model, part);
}

/**
 * Build the change set that undoes another (AD-5): each part swapped, last part first.
 * @param changeSet - The change set to undo.
 * @returns Its inverse.
 */
export function invertChangeSet(changeSet: ChangeSet): ChangeSet {
  const parts = changeSet.parts.map((part) => invertPart(part));
  return { touchedMonths: changeSet.touchedMonths, parts: parts.reverse() };
}

/**
 * @param part - One part.
 * @returns The part with its before and after swapped.
 */
function invertPart<K extends PartKind>(part: PartOf<K>): PartOf<K> {
  return INVERT[part.kind](part);
}

/**
 * Find the closed months that stop undo at a change set (AD-5): one of its parts is also in an open
 * month, such as a transfer pair across two months, so it cannot be undone for that month alone.
 * @param changeSet - A change set from the undo history.
 * @param months - The months that are closed.
 * @returns The closed months to name in the message, in order; empty when undo may go on.
 */
export function monthsStoppingUndo(
  changeSet: ChangeSet,
  months: readonly YearMonth[],
): readonly YearMonth[] {
  const closed = new Set<PartScope>(months);
  const split = changeSet.parts
    .map(monthsOf)
    .filter((scopes) => !scopes.every((scope) => closed.has(scope)));
  return months.filter((month) => split.some((scopes) => scopes.includes(month))).sort();
}

/**
 * Take a closed month's parts out of a change set (AD-5), so undoing the rest leaves that month as
 * it was frozen. Undo removes an added record by id, so the parts left need no renumbering.
 * @param changeSet - A change set from the undo history.
 * @param months - The months that closed.
 * @returns The change set without those months' parts or touched months.
 */
export function withoutMonths(changeSet: ChangeSet, months: readonly YearMonth[]): ChangeSet {
  const closed = new Set<PartScope>(months);
  return {
    parts: changeSet.parts.filter((part) => !monthsOf(part).some((month) => closed.has(month))),
    touchedMonths: changeSet.touchedMonths.filter((month) => !closed.has(month)),
  };
}

/**
 * @param part - One part.
 * @returns What it belongs to: one month or `global`, or both months of a pair across two.
 */
function monthsOf(part: ChangePart): readonly PartScope[] {
  return part.kind === PART_KIND.transferDecision && part.otherMonth !== null
    ? [part.scope, part.otherMonth]
    : [part.scope];
}
