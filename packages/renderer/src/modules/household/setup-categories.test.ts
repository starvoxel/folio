// ------------------------------
// setup-categories.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  applyCommand,
  CATEGORY_COMMAND,
  createBudget,
  fixedClock,
  INCOME_CATEGORY_ID,
  localDate,
  type CommandContext,
  type IdSource,
} from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  addDraftCategory,
  CATEGORY_INPUT_FAILURE,
  chooseTemplate,
  chosenCategories,
  removeDraftCategory,
  renameDraftCategory,
  setCategoryEnabled,
} from './setup-categories.js';

const budget = createBudget('Plan', fixedClock(localDate('2026-11-27')), SHIPPED_REGISTRY);
const context: CommandContext = {
  lockedMonths: [],
  carriedModules: {},
  registry: SHIPPED_REGISTRY,
};

/**
 * @param seed - One hexadecimal digit.
 * @returns A source of distinct ids.
 */
function idsFrom(seed: string): IdSource {
  let next = 0;
  return () => {
    next += 1;
    return `${seed.repeat(8)}-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}

describe('categoryReview', () => {
  const start = chooseTemplate('detailed', idsFrom('c'));
  const main = start.categories.find(
    (category) => category.parentId === null && category.id !== INCOME_CATEGORY_ID,
  );
  const child = start.categories.find((category) => category.parentId === main?.id);

  describe('chooseTemplate', () => {
    it('switchesEveryCategoryOn', () => {
      expect(start.categories.filter((category) => !category.enabled)).toEqual([]);
    });
  });

  describe('setCategoryEnabled', () => {
    it('switchesOffAMainCategoryAndItsSubcategories', () => {
      const off = main ? setCategoryEnabled(start, main.id, false) : start;
      const flagged = off.categories
        .filter((category) => !category.enabled)
        .map((category) => category.id);
      expect(flagged).toContain(child?.id);
    });

    it('keepsIncomeOn', () => {
      expect(setCategoryEnabled(start, INCOME_CATEGORY_ID, false)).toBe(start);
    });
  });

  describe('setCategoryEnabledOnASubcategory', () => {
    it('switchesItsMainCategoryOnToo', () => {
      const off = main ? setCategoryEnabled(start, main.id, false) : start;
      const on = child ? setCategoryEnabled(off, child.id, true) : off;
      expect(on.categories.find((category) => category.id === main?.id)?.enabled).toBe(true);
    });

    it('leavesTheOtherSubcategoriesOff', () => {
      const off = main ? setCategoryEnabled(start, main.id, false) : start;
      const on = child ? setCategoryEnabled(off, child.id, true) : off;
      const siblings = on.categories.filter(
        (category) => category.parentId === main?.id && category.id !== child?.id,
      );
      expect(siblings.filter((category) => category.enabled)).toEqual([]);
    });
  });

  describe('anySequenceOfSwitches', () => {
    it('givesCommandsTheModelAccepts', () => {
      const ids = start.categories.map((category) => category.id);
      fc.assert(
        fc.property(
          fc.array(fc.tuple(fc.constantFrom(...ids), fc.boolean()), { maxLength: 20 }),
          (switches) => {
            const draft = switches.reduce(
              (current, [id, enabled]) => setCategoryEnabled(current, id, enabled),
              start,
            );
            const command = {
              kind: CATEGORY_COMMAND.applyTemplate,
              categories: chosenCategories(draft),
            };
            expect(applyCommand(budget, command, context).ok).toBe(true);
          },
        ),
      );
    });
  });

  describe('renameDraftCategory', () => {
    it('changesTheName', () => {
      const renamed = main ? renameDraftCategory(start, main.id, ' Home ') : start;
      expect(renamed.categories.find((category) => category.id === main?.id)?.name).toBe('Home');
    });

    it('ignoresABlankName', () => {
      expect(main ? renameDraftCategory(start, main.id, ' ') : start).toBe(start);
    });
  });

  describe('addDraftCategory', () => {
    it('addsAMainCategory', () => {
      const result = addDraftCategory(start, 'Pets', null, idsFrom('d'));
      expect(result.ok && result.value.categories).toHaveLength(start.categories.length + 1);
    });

    it('refusesABlankName', () => {
      const result = addDraftCategory(start, ' ', null, idsFrom('d'));
      expect(!result.ok && result.error).toBe(CATEGORY_INPUT_FAILURE.nameEmpty);
    });

    it('refusesAParentThatIsASubcategory', () => {
      const result = addDraftCategory(start, 'Deeper', child?.id ?? null, idsFrom('d'));
      expect(!result.ok && result.error).toBe(CATEGORY_INPUT_FAILURE.unknownParent);
    });
  });

  describe('removeDraftCategory', () => {
    it('removesAMainCategoryWithItsSubcategories', () => {
      const removed = main ? removeDraftCategory(start, main.id) : start;
      expect(removed.categories.map((category) => category.id)).not.toContain(child?.id);
    });

    it('keepsIncome', () => {
      expect(removeDraftCategory(start, INCOME_CATEGORY_ID)).toBe(start);
    });
  });
});
