// ------------------------------
// category-commands.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The commands on categories, with their refusal codes and the functions that plan them. */

import type { BudgetModel } from '../../budget/model.js';
import { GLOBAL_SCOPE, type ChangePart } from '../../commands/change-set.js';
import { FAILURE, type PlainFailureCode } from '../../commands/failure.js';
import type { PlanContext, Planned, Planners } from '../../commands/planner.js';
import type { Id } from '../../domain/id.js';
import { err, ok } from '../../support/result.js';
import { INCOME_CATEGORY_ID, type Category } from './category.js';
import { categoriesInUse } from './category-usage.js';
import { HOUSEHOLD_CHANGE } from './changes.js';
import { planWithLines, recategorizeOpenLines } from './recategorize.js';
import { lineByHand } from './transaction.js';

/** The kinds of the category commands. */
export const CATEGORY_COMMAND = {
  addCategory: 'addCategory',
  renameCategory: 'renameCategory',
  removeCategory: 'removeCategory',
  archiveCategory: 'archiveCategory',
  unarchiveCategory: 'unarchiveCategory',
  applyTemplate: 'applyTemplate',
} as const;

/** Why only a category command can be refused. */
export const CATEGORY_FAILURE = {
  unknownCategory: 'unknownCategory',
  incomeProtected: 'incomeProtected',
  invalidParent: 'invalidParent',
  categoryInUse: 'categoryInUse',
  categoryArchived: 'categoryArchived',
  /** The category lines move to must be a current one that is not itself being archived. */
  invalidTarget: 'invalidTarget',
} as const;

/** One of the values of `CATEGORY_FAILURE`. */
export type CategoryFailureCode = (typeof CATEGORY_FAILURE)[keyof typeof CATEGORY_FAILURE];

/** A refusal code, shared or a category's own. */
type CategoryRefusalCode = PlainFailureCode | CategoryFailureCode;

/** The commands on categories. */
export type CategoryCommand =
  | {
      readonly kind: typeof CATEGORY_COMMAND.addCategory;
      readonly id: Id<'Category'>;
      readonly name: string;
      readonly parentId: Id<'Category'> | null;
    }
  | {
      readonly kind: typeof CATEGORY_COMMAND.renameCategory;
      readonly id: Id<'Category'>;
      readonly name: string;
    }
  | { readonly kind: typeof CATEGORY_COMMAND.removeCategory; readonly id: Id<'Category'> }
  | {
      /** With a target, this is a merge (C1.2). */
      readonly kind: typeof CATEGORY_COMMAND.archiveCategory;
      readonly id: Id<'Category'>;
      /** Where its rules and open-month lines go, or null to leave the lines uncategorized. */
      readonly moveTo: Id<'Category'> | null;
    }
  | { readonly kind: typeof CATEGORY_COMMAND.unarchiveCategory; readonly id: Id<'Category'> }
  | {
      readonly kind: typeof CATEGORY_COMMAND.applyTemplate;
      /** The whole category set, Income first or anywhere in it; it replaces the current one. */
      readonly categories: readonly Category[];
    };

/** The function that plans each category command. */
export const CATEGORY_PLANNERS: Planners<CategoryCommand, CategoryFailureCode> = {
  [CATEGORY_COMMAND.addCategory]: planAddCategory,
  [CATEGORY_COMMAND.renameCategory]: planRenameCategory,
  [CATEGORY_COMMAND.removeCategory]: planRemoveCategory,
  [CATEGORY_COMMAND.archiveCategory]: planArchiveCategory,
  [CATEGORY_COMMAND.unarchiveCategory]: planUnarchiveCategory,
  [CATEGORY_COMMAND.applyTemplate]: planApplyTemplate,
};

/**
 * Wrap category parts, which no month owns.
 * @param parts - The parts.
 * @returns A successful plan.
 */
function globalChange(parts: readonly ChangePart[]): Planned {
  return ok({ parts, touchedMonths: [] });
}

/**
 * @param model - The model.
 * @param command - The add command.
 * @returns The plan.
 */
function planAddCategory(
  model: BudgetModel,
  command: Extract<CategoryCommand, { kind: typeof CATEGORY_COMMAND.addCategory }>,
): Planned<CategoryFailureCode> {
  const name = command.name.trim();
  if (name === '') {
    return err({ code: FAILURE.nameEmpty });
  }
  if (model.categories.some((category) => category.id === command.id)) {
    return err({ code: FAILURE.duplicateId });
  }
  if (command.parentId !== null) {
    const parent = model.categories.find((category) => category.id === command.parentId);
    if (parent?.parentId !== null) {
      return err({ code: CATEGORY_FAILURE.invalidParent });
    }
    if (parent.isArchived) {
      return err({ code: CATEGORY_FAILURE.categoryArchived });
    }
  }
  const category: Category = {
    id: command.id,
    name,
    parentId: command.parentId,
    isArchived: false,
  };
  return globalChange([
    {
      kind: HOUSEHOLD_CHANGE.category,
      scope: GLOBAL_SCOPE,
      before: null,
      after: { index: model.categories.length, value: category },
    },
  ]);
}

/**
 * @param model - The model.
 * @param command - The rename command.
 * @returns The plan.
 */
function planRenameCategory(
  model: BudgetModel,
  command: Extract<CategoryCommand, { kind: typeof CATEGORY_COMMAND.renameCategory }>,
): Planned<CategoryFailureCode> {
  const index = model.categories.findIndex((category) => category.id === command.id);
  const before = model.categories[index];
  if (before === undefined) {
    return err({ code: CATEGORY_FAILURE.unknownCategory });
  }
  const name = command.name.trim();
  if (name === '') {
    return err({ code: FAILURE.nameEmpty });
  }
  return globalChange([
    {
      kind: HOUSEHOLD_CHANGE.category,
      scope: GLOBAL_SCOPE,
      before: { index, value: before },
      after: { index, value: { ...before, name } },
    },
  ]);
}

/**
 * Remove a category and, for a main one, its subcategories. One that a line or a rule uses is
 * archived instead.
 * @param model - The model.
 * @param command - The remove command.
 * @returns The plan.
 */
function planRemoveCategory(
  model: BudgetModel,
  command: Extract<CategoryCommand, { kind: typeof CATEGORY_COMMAND.removeCategory }>,
): Planned<CategoryFailureCode> {
  if (command.id === INCOME_CATEGORY_ID) {
    return err({ code: CATEGORY_FAILURE.incomeProtected });
  }
  if (!model.categories.some((category) => category.id === command.id)) {
    return err({ code: CATEGORY_FAILURE.unknownCategory });
  }
  const used = categoriesInUse(model);
  if (withSubcategories(model, command.id).some((category) => used.has(category.id))) {
    return err({ code: CATEGORY_FAILURE.categoryInUse });
  }
  const parts: ChangePart[] = [];
  model.categories.forEach((category, index) => {
    if (category.id === command.id || category.parentId === command.id) {
      parts.push({
        kind: HOUSEHOLD_CHANGE.category,
        scope: GLOBAL_SCOPE,
        before: { index, value: category },
        after: null,
      });
    }
  });
  // Highest index first, so each recorded index is still right when its part is applied.
  return globalChange(parts.reverse());
}

/**
 * @param model - The model.
 * @param id - A category.
 * @returns It and, for a main one, its subcategories.
 */
function withSubcategories(model: BudgetModel, id: Id<'Category'>): readonly Category[] {
  return model.categories.filter((category) => category.id === id || category.parentId === id);
}

/**
 * Archive a category and, for a main one, its subcategories. Its lines in open months and its rules
 * move to the target. With no target the lines become uncategorized and the rules are switched off,
 * since a rule may not give an archived category. Locked months keep it (C1.2).
 * @param model - The model.
 * @param command - The archive command.
 * @param context - The locked months.
 * @returns The plan.
 */
function planArchiveCategory(
  model: BudgetModel,
  command: Extract<CategoryCommand, { kind: typeof CATEGORY_COMMAND.archiveCategory }>,
  context: PlanContext,
): Planned<CategoryFailureCode> {
  const { id, moveTo } = command;
  if (id === INCOME_CATEGORY_ID) {
    return err({ code: CATEGORY_FAILURE.incomeProtected });
  }
  const problem = liveCategoryProblem(model, id);
  if (problem !== null) {
    return err({ code: problem });
  }
  const archived = new Set(withSubcategories(model, id).map((category) => category.id));
  if (moveTo !== null && (archived.has(moveTo) || liveCategoryProblem(model, moveTo) !== null)) {
    return err({ code: CATEGORY_FAILURE.invalidTarget });
  }
  const categories = model.categories.flatMap((value, index): ChangePart[] =>
    archived.has(value.id) && !value.isArchived
      ? [categoryPart(value, index, { ...value, isArchived: true }, index)]
      : [],
  );
  const rules = model.rules.flatMap((value, index): ChangePart[] => {
    if (!archived.has(value.categoryId)) {
      return [];
    }
    const after =
      moveTo === null ? { ...value, isDisabled: true } : { ...value, categoryId: moveTo };
    return [
      {
        kind: HOUSEHOLD_CHANGE.rule,
        scope: GLOBAL_SCOPE,
        before: { index, value },
        after: { index, value: after },
      },
    ];
  });
  const lines = recategorizeOpenLines(model, context.lockedMonths, (line) => {
    if (line.categoryId === null || !archived.has(line.categoryId)) {
      return line;
    }
    return moveTo === null ? lineByHand(line.amount, null) : { ...line, categoryId: moveTo };
  });
  return planWithLines(model, [...categories, ...rules], lines);
}

/**
 * Bring an archived category back, and the main one above it if that is archived too. A main one's
 * subcategories stay archived, since some may have been archived before it. No line changes, and
 * its rules stay off until someone switches them on.
 * @param model - The model.
 * @param command - The unarchive command.
 * @returns The plan.
 */
function planUnarchiveCategory(
  model: BudgetModel,
  command: Extract<CategoryCommand, { kind: typeof CATEGORY_COMMAND.unarchiveCategory }>,
): Planned<CategoryFailureCode> {
  const category = model.categories.find((held) => held.id === command.id);
  if (category === undefined) {
    return err({ code: CATEGORY_FAILURE.unknownCategory });
  }
  if (!category.isArchived) {
    return err({ code: FAILURE.notArchived });
  }
  return globalChange(
    model.categories.flatMap((value, index): ChangePart[] =>
      value.isArchived && (value.id === category.id || value.id === category.parentId)
        ? [categoryPart(value, index, { ...value, isArchived: false }, index)]
        : [],
    ),
  );
}

/**
 * Check a category that a line or a rule is about to get.
 * @param model - The model.
 * @param id - The category.
 * @returns The refusal code, or null when it is a current category.
 */
export function liveCategoryProblem(
  model: BudgetModel,
  id: Id<'Category'>,
): CategoryFailureCode | null {
  const category = model.categories.find((held) => held.id === id);
  if (category === undefined) {
    return CATEGORY_FAILURE.unknownCategory;
  }
  return category.isArchived ? CATEGORY_FAILURE.categoryArchived : null;
}

/**
 * Replace the category set with a template's, or a copied file's (S1.6). It is a starting set for a
 * new budget, so it is refused once any category is in use. Income stays first, wherever the list has it.
 * @param model - The model.
 * @param command - The apply command.
 * @returns The plan.
 */
function planApplyTemplate(
  model: BudgetModel,
  command: Extract<CategoryCommand, { kind: typeof CATEGORY_COMMAND.applyTemplate }>,
): Planned<CategoryFailureCode> {
  const checked = checkCategorySet(command.categories);
  if (checked !== null) {
    return err({ code: checked });
  }
  const used = categoriesInUse(model);
  if (model.categories.some((category) => used.has(category.id))) {
    return err({ code: CATEGORY_FAILURE.categoryInUse });
  }
  const parts: ChangePart[] = [];
  // Highest index first, so each recorded index is still right when its part is applied.
  for (let index = model.categories.length - 1; index >= 0; index -= 1) {
    const category = model.categories[index];
    if (category !== undefined && category.id !== INCOME_CATEGORY_ID) {
      parts.push(categoryPart(category, index, null, null));
    }
  }
  const incomeIndex = model.categories.findIndex((category) => category.id === INCOME_CATEGORY_ID);
  const income = command.categories.find((category) => category.id === INCOME_CATEGORY_ID);
  const before = model.categories[incomeIndex];
  if (before !== undefined && income !== undefined && before.name !== income.name.trim()) {
    parts.push(
      categoryPart(before, incomeIndex, { ...before, name: income.name.trim() }, incomeIndex),
    );
  }
  let next = incomeIndex >= 0 ? 1 : 0;
  for (const category of command.categories) {
    if (category.id !== INCOME_CATEGORY_ID || incomeIndex < 0) {
      parts.push(categoryPart(null, null, { ...category, name: category.name.trim() }, next));
      next += 1;
    }
  }
  return globalChange(parts);
}

/**
 * Check a whole category set before it replaces the current one.
 * @param categories - The proposed set.
 * @returns The refusal code, or null when the set is sound.
 */
function checkCategorySet(categories: readonly Category[]): CategoryRefusalCode | null {
  const seen = new Set<string>();
  const mains = new Set(categories.filter((c) => c.parentId === null).map((c) => c.id));
  if (!mains.has(INCOME_CATEGORY_ID)) {
    return CATEGORY_FAILURE.incomeProtected;
  }
  for (const category of categories) {
    if (category.name.trim() === '') {
      return FAILURE.nameEmpty;
    }
    if (seen.has(category.id)) {
      return FAILURE.duplicateId;
    }
    seen.add(category.id);
    if (category.parentId !== null && !mains.has(category.parentId)) {
      return CATEGORY_FAILURE.invalidParent;
    }
  }
  return null;
}

/**
 * Make one part of a category change.
 * @param before - The category as it was, or null when it is new.
 * @param beforeIndex - Where it was.
 * @param after - The category as it becomes, or null when it is removed.
 * @param afterIndex - Where it goes.
 * @returns The part.
 */
function categoryPart(
  before: Category | null,
  beforeIndex: number | null,
  after: Category | null,
  afterIndex: number | null,
): ChangePart {
  return {
    kind: HOUSEHOLD_CHANGE.category,
    scope: GLOBAL_SCOPE,
    before: before === null || beforeIndex === null ? null : { index: beforeIndex, value: before },
    after: after === null || afterIndex === null ? null : { index: afterIndex, value: after },
  };
}
