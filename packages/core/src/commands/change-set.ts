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

import type { PartKey } from '../file/manifest.js';
import type { YearMonth } from '../domain/local-date.js';
import type { ModuleChanges } from '../module-host/module-types.js';
import type { Account } from '../shared/account.js';
import type { BudgetModel, SetupStep } from '../budget/model.js';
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

/** The kinds of the shared core's change parts; a module adds its own. */
export const PART_KIND = {
  account: 'account',
  observation: 'observation',
  enabledModules: 'enabledModules',
  setupProgress: 'setupProgress',
  modulePart: 'modulePart',
} as const;

/** The scope of a part no month owns. */
export const GLOBAL_SCOPE = 'global';

/** What a part belongs to (AD-5): a month, or `GLOBAL_SCOPE`. */
export type PartScope = typeof GLOBAL_SCOPE | YearMonth;

/** A change part of the shared core. */
type CoreChangePart =
  | ({
      readonly kind: typeof PART_KIND.account;
      /** A month only for the starting balance date an import sets, which stays with its rows. */
      readonly scope: PartScope;
    } & EntityChange<Account>)
  | ({
      readonly kind: typeof PART_KIND.observation;
      readonly scope: PartScope;
    } & EntityChange<Observation>)
  | {
      readonly kind: typeof PART_KIND.enabledModules;
      readonly scope: typeof GLOBAL_SCOPE;
      readonly before: readonly string[];
      readonly after: readonly string[];
    }
  | {
      readonly kind: typeof PART_KIND.setupProgress;
      readonly scope: typeof GLOBAL_SCOPE;
      readonly before: readonly SetupStep[];
      readonly after: readonly SetupStep[];
    }
  | {
      readonly kind: typeof PART_KIND.modulePart;
      readonly scope: typeof GLOBAL_SCOPE;
      readonly key: PartKey;
      readonly before: { readonly value: unknown } | null;
      readonly after: { readonly value: unknown } | null;
    };

/** The kinds of change part the modules add. */
export type ModuleChangeKind = keyof ModuleChanges;

/** A change part of a module. */
type ModuleChangePart = {
  [K in ModuleChangeKind]: { readonly kind: K } & ModuleChanges[K];
}[ModuleChangeKind];

/**
 * One part of a change set. Accounts are global (AD-5); a record that belongs to a month says which
 * in its scope.
 */
export type ChangePart = CoreChangePart | ModuleChangePart;

/** The kinds of part. */
type PartKind = ChangePart['kind'];

/** One part of a given kind. */
export type PartOf<K extends PartKind> = Extract<ChangePart, { readonly kind: K }>;

/** How one kind of part changes the model. */
export interface ChangeApplier<K extends PartKind> {
  readonly apply: (model: BudgetModel, part: PartOf<K>) => BudgetModel;
}

/** Where the modules' appliers are found; a `ModuleRegistry` is one. */
export interface ChangeAppliers {
  readonly changes: { readonly [K in ModuleChangeKind]?: ChangeApplier<K> };
}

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
export function replaceIn<T extends { readonly id: string }>(
  list: readonly T[],
  change: EntityChange<T>,
): readonly T[] {
  const { before, after } = change;
  // An edit that stays in place, the case a rule change repeats for thousands of lines.
  if (after !== null && before?.index === after.index && list[after.index]?.id === after.value.id) {
    return list.with(after.index, after.value);
  }
  const without = before === null ? list : list.filter((item) => item.id !== before.value.id);
  return after === null
    ? without
    : [...without.slice(0, after.index), after.value, ...without.slice(after.index)];
}

/** How each of the shared core's kinds of part changes the model. */
const CORE_APPLIERS: { readonly [K in CoreChangePart['kind']]: ChangeApplier<K> } = {
  [PART_KIND.account]: {
    apply: (model, part) => ({ ...model, accounts: replaceIn(model.accounts, part) }),
  },
  [PART_KIND.observation]: {
    apply: (model, part) => ({ ...model, observations: replaceIn(model.observations, part) }),
  },
  [PART_KIND.enabledModules]: {
    apply: (model, part) => ({
      ...model,
      settings: { ...model.settings, enabledModules: part.after },
    }),
  },
  [PART_KIND.setupProgress]: {
    apply: (model, part) => ({
      ...model,
      settings: { ...model.settings, setup: { completedSteps: part.after } },
    }),
  },
  [PART_KIND.modulePart]: {
    apply: (model, part) => {
      const rest = Object.fromEntries(
        Object.entries(model.moduleParts).filter(([key]) => key !== part.key),
      );
      return {
        ...model,
        moduleParts: part.after === null ? rest : { ...rest, [part.key]: part.after.value },
      };
    },
  },
};

/**
 * Apply a change set to a model. It does not check anything; `applyCommand` does that first.
 * @param model - The model.
 * @param changeSet - The change set.
 * @param modules - The registered modules, for their own kinds of part.
 * @returns The new model.
 */
export function applyChangeSet(
  model: BudgetModel,
  changeSet: ChangeSet,
  modules: ChangeAppliers,
): BudgetModel {
  return changeSet.parts.reduce<BudgetModel>((next, part) => applyPart(next, part, modules), model);
}

/**
 * @param model - The model.
 * @param part - One part.
 * @param modules - The registered modules.
 * @returns The model with that part applied.
 * @throws {RangeError} When no registered module applies the part, which is a bug.
 */
function applyPart<K extends PartKind>(
  model: BudgetModel,
  part: PartOf<K>,
  modules: ChangeAppliers,
): BudgetModel {
  const appliers: { readonly [P in PartKind]?: ChangeApplier<P> } = {
    ...modules.changes,
    ...CORE_APPLIERS,
  };
  const applier = appliers[part.kind];
  if (applier === undefined) {
    throw new RangeError(`No module applies a ${part.kind} change`);
  }
  return applier.apply(model, part);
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
function invertPart<P extends ChangePart>(part: P): P {
  return { ...part, before: part.after, after: part.before };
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
    .map(partMonths)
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
    parts: changeSet.parts.filter((part) => !partMonths(part).some((month) => closed.has(month))),
    touchedMonths: changeSet.touchedMonths.filter((month) => !closed.has(month)),
  };
}

/** What a part belongs to; a kind may give it a second month. */
export interface PartMonths {
  readonly scope: PartScope;
  readonly otherMonth?: YearMonth | null;
}

/**
 * @param part - One part.
 * @returns What it belongs to: one month or `global`, or both months of a part across two.
 */
export function partMonths(part: PartMonths): readonly PartScope[] {
  const other = part.otherMonth ?? null;
  return other === null ? [part.scope] : [part.scope, other];
}
