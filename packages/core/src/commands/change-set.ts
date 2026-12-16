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

/** One part of a change set. Accounts and categories are global (AD-5); months arrive later. */
export type ChangePart =
  | ({ readonly kind: 'account'; readonly scope: 'global' } & EntityChange<Account>)
  | ({
      readonly kind: 'householdAccount';
      readonly scope: 'global';
    } & EntityChange<HouseholdAccount>)
  | ({ readonly kind: 'observation'; readonly scope: 'global' } & EntityChange<Observation>)
  | {
      readonly kind: 'enabledModules';
      readonly scope: 'global';
      readonly before: readonly string[];
      readonly after: readonly string[];
    }
  | {
      readonly kind: 'setupProgress';
      readonly scope: 'global';
      readonly before: readonly SetupStep[];
      readonly after: readonly SetupStep[];
    }
  | {
      readonly kind: 'modulePart';
      readonly scope: 'global';
      /** The part's name. */
      readonly name: string;
      readonly before: { readonly value: unknown } | null;
      readonly after: { readonly value: unknown } | null;
    }
  | ({ readonly kind: 'category'; readonly scope: 'global' } & EntityChange<Category>);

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
  account: (model, part) => ({ ...model, accounts: replaceIn(model.accounts, part) }),
  householdAccount: (model, part) => ({
    ...model,
    householdAccounts: replaceIn(model.householdAccounts, part),
  }),
  observation: (model, part) => ({
    ...model,
    observations: replaceIn(model.observations, part),
  }),
  category: (model, part) => ({ ...model, categories: replaceIn(model.categories, part) }),
  enabledModules: (model, part) => ({
    ...model,
    settings: { ...model.settings, enabledModules: part.after },
  }),
  setupProgress: (model, part) => ({
    ...model,
    settings: { ...model.settings, setup: { completedSteps: part.after } },
  }),
  modulePart: (model, part) => {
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
  account: (part) => ({ ...part, before: part.after, after: part.before }),
  householdAccount: (part) => ({ ...part, before: part.after, after: part.before }),
  observation: (part) => ({ ...part, before: part.after, after: part.before }),
  category: (part) => ({ ...part, before: part.after, after: part.before }),
  enabledModules: (part) => ({ ...part, before: part.after, after: part.before }),
  setupProgress: (part) => ({ ...part, before: part.after, after: part.before }),
  modulePart: (part) => ({ ...part, before: part.after, after: part.before }),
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
