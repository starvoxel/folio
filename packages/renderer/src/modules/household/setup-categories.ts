// ------------------------------
// setup-categories.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The categories half of the setup draft: the template chosen and the review of its categories, as
 * pure functions that edit it.
 */

import {
  INCOME_CATEGORY_ID,
  err,
  instantiateTemplate,
  newId,
  ok,
  type Category,
  type Id,
  type IdSource,
  type Result,
  type TemplateId,
} from '@folio/core';

/** Why a category could not be added to the draft. */
export const CATEGORY_INPUT_FAILURE = {
  nameEmpty: 'nameEmpty',
  unknownParent: 'unknownParent',
} as const;

/** One reason a category could not be added. */
export type CategoryInputFailure =
  (typeof CATEGORY_INPUT_FAILURE)[keyof typeof CATEGORY_INPUT_FAILURE];

/** A category in the review screen: it can be switched off, renamed or removed before it is used. */
export interface DraftCategory {
  readonly id: Id<'Category'>;
  readonly name: string;
  readonly parentId: Id<'Category'> | null;
  readonly enabled: boolean;
}

/** The id of the categories screen, which the model records when it is finished. */
export const CATEGORIES_STEP = 'categories';

/** What the household module holds in the setup draft. */
export interface CategoryDraft {
  readonly template: TemplateId | null;
  readonly categories: readonly DraftCategory[];
}

/** The draft before a template is chosen. */
export const NO_CATEGORIES: CategoryDraft = { template: null, categories: [] };

declare module '../../module-host/module-types.js' {
  interface ModuleDrafts {
    readonly household?: CategoryDraft;
  }
}

/**
 * Start the review screen from a template; the earlier choice and its edits are replaced.
 * @param template - The template.
 * @param ids - Supplies the categories' ids.
 * @returns A draft with every category of the template switched on.
 */
export function chooseTemplate(template: TemplateId, ids: IdSource): CategoryDraft {
  return {
    template,
    categories: instantiateTemplate(template, ids).map((category) => ({
      ...category,
      enabled: true,
    })),
  };
}

/**
 * Switch a category on or off. Income cannot be switched off, a subcategory follows its main
 * category, and switching a subcategory on switches its main category on.
 * @param draft - The draft.
 * @param categoryId - The category.
 * @param enabled - Whether it is wanted.
 * @returns The new draft.
 */
export function setCategoryEnabled(
  draft: CategoryDraft,
  categoryId: Id<'Category'>,
  enabled: boolean,
): CategoryDraft {
  if (categoryId === INCOME_CATEGORY_ID) {
    return draft;
  }
  const parentId = draft.categories.find((category) => category.id === categoryId)?.parentId;
  const changes = (category: DraftCategory): boolean =>
    category.id === categoryId ||
    category.parentId === categoryId ||
    // A subcategory needs its main category, so switching one on brings its main category with it.
    (enabled && category.id === parentId);
  return {
    ...draft,
    categories: draft.categories.map((category) =>
      changes(category) ? { ...category, enabled } : category,
    ),
  };
}

/**
 * Rename a category.
 * @param draft - The draft.
 * @param categoryId - The category.
 * @param name - The new name; a blank one changes nothing.
 * @returns The new draft.
 */
export function renameDraftCategory(
  draft: CategoryDraft,
  categoryId: Id<'Category'>,
  name: string,
): CategoryDraft {
  if (name.trim() === '') {
    return draft;
  }
  return {
    ...draft,
    categories: draft.categories.map((category) =>
      category.id === categoryId ? { ...category, name: name.trim() } : category,
    ),
  };
}

/**
 * Add a category of the person's own.
 * @param draft - The draft.
 * @param name - The name.
 * @param parentId - The main category it sits under, or null for a main category.
 * @param ids - Supplies the id.
 * @returns The new draft, or why it was refused.
 */
export function addDraftCategory(
  draft: CategoryDraft,
  name: string,
  parentId: Id<'Category'> | null,
  ids: IdSource,
): Result<CategoryDraft, CategoryInputFailure> {
  if (name.trim() === '') {
    return err(CATEGORY_INPUT_FAILURE.nameEmpty);
  }
  const parent = draft.categories.find((category) => category.id === parentId);
  if (parentId !== null && parent?.parentId !== null) {
    return err(CATEGORY_INPUT_FAILURE.unknownParent);
  }
  const added: DraftCategory = {
    id: newId<'Category'>(ids),
    name: name.trim(),
    parentId,
    enabled: parent?.enabled ?? true,
  };
  return ok({ ...draft, categories: [...draft.categories, added] });
}

/**
 * Remove a category and its subcategories. Income cannot be removed.
 * @param draft - The draft.
 * @param categoryId - The category.
 * @returns The new draft.
 */
export function removeDraftCategory(
  draft: CategoryDraft,
  categoryId: Id<'Category'>,
): CategoryDraft {
  if (categoryId === INCOME_CATEGORY_ID) {
    return draft;
  }
  return {
    ...draft,
    categories: draft.categories.filter(
      (category) => category.id !== categoryId && category.parentId !== categoryId,
    ),
  };
}

/**
 * The categories the file will get: the ones switched on.
 * @param draft - The draft.
 * @returns Them, as the model holds them.
 */
export function chosenCategories(draft: CategoryDraft): readonly Category[] {
  return draft.categories
    .filter((category) => category.enabled)
    .map(({ id, name, parentId }) => ({ id, name, parentId, isArchived: false }));
}
