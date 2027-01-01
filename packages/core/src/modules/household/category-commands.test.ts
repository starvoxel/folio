// ------------------------------
// category-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  CATEGORIZED_BUDGET,
  CATEGORY,
  NOVEMBER,
  SHOP,
  addRule,
  categoryOf,
  lineOf,
  linesOf,
} from '#tests/support/categorized-budget.js';
import { describedAs, inventedCategoryId } from '#tests/support/invented-rules.js';
import { contextWith, refusal, run } from '#tests/support/run-command.js';
import type { BudgetModel } from '../../budget/model.js';
import { createBudget } from '../../budget/create-budget.js';
import { applyCommand } from '../../commands/apply-command.js';
import { applyChangeSet, invertChangeSet } from '../../commands/change-set.js';
import type { Command } from '../../commands/command.js';
import { FAILURE } from '../../commands/failure.js';
import { fixedClock } from '../../domain/clock.js';
import { id, type Id } from '../../domain/id.js';
import { localDate } from '../../domain/local-date.js';
import { CATEGORY_COMMAND, CATEGORY_FAILURE } from './category-commands.js';
import { instantiateTemplate } from './category-templates.js';
import { INCOME_CATEGORY_ID, type Category } from './category.js';
import { LINE_COMMAND } from './line-commands.js';
import { CATEGORY_SET_BY } from './transaction.js';
import { SHIPPED_REGISTRY } from '../../startup.js';

const categoryId = (n: number): ReturnType<typeof id<'Category'>> =>
  id<'Category'>(`cccccccc-0000-4000-8000-${String(n).padStart(12, '0')}`);
const noContext = contextWith();
const empty = createBudget('Household 2027', fixedClock(localDate('2026-11-27')), SHIPPED_REGISTRY);

const { food, groceries, dining, travel } = CATEGORY;

/**
 * @param id - The category.
 * @param moveTo - Where its lines go, or null.
 * @returns The command that archives it.
 */
function archive(id: Id<'Category'>, moveTo: Id<'Category'> | null = null): Command {
  return { kind: CATEGORY_COMMAND.archiveCategory, id, moveTo };
}

/**
 * @param id - The category.
 * @returns The command that brings it back.
 */
function unarchive(id: Id<'Category'>): Command {
  return { kind: CATEGORY_COMMAND.unarchiveCategory, id };
}

/**
 * @param model - The model.
 * @returns Its archived categories.
 */
function archivedIn(model: BudgetModel): readonly Id<'Category'>[] {
  return model.categories.filter((category) => category.isArchived).map((each) => each.id);
}

const COMMANDS: readonly Command[] = [
  addRule(1, groceries, [describedAs('maple lane')]),
  {
    kind: LINE_COMMAND.setLineCategory,
    line: lineOf(SHOP.cafeDecember),
    categoryId: dining,
  },
];
const used = COMMANDS.reduce((model, command) => run(model, command), CATEGORIZED_BUDGET);

describe('applyCommand', () => {
  describe('categoryEdits', () => {
    it('addsMainAndSubCategoriesAndRenamesThem', () => {
      let model = run(empty, {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(1),
        name: 'Food',
        parentId: null,
      });
      model = run(model, {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(2),
        name: 'Groceries',
        parentId: categoryId(1),
      });
      model = run(model, {
        kind: CATEGORY_COMMAND.renameCategory,
        id: categoryId(2),
        name: ' Supermarket ',
      });
      expect(model.categories.map((category) => category.name)).toEqual([
        'Income',
        'Food',
        'Supermarket',
      ]);
    });

    it('refusesAThirdLevelAndAMissingParent', () => {
      let model = run(empty, {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(1),
        name: 'Food',
        parentId: null,
      });
      model = run(model, {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(2),
        name: 'Groceries',
        parentId: categoryId(1),
      });
      const third: Command = {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(3),
        name: 'Deep',
        parentId: categoryId(2),
      };
      expect(refusal(model, third)).toEqual({ code: CATEGORY_FAILURE.invalidParent });
      expect(refusal(model, { ...third, parentId: categoryId(9) })).toEqual({
        code: CATEGORY_FAILURE.invalidParent,
      });
    });

    it('removesAMainCategoryWithItsSubcategories', () => {
      let model = run(empty, {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(1),
        name: 'Food',
        parentId: null,
      });
      model = run(model, {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(2),
        name: 'Groceries',
        parentId: categoryId(1),
      });
      model = run(model, { kind: CATEGORY_COMMAND.removeCategory, id: categoryId(1) });
      expect(model.categories.map((category) => category.name)).toEqual(['Income']);
    });
  });

  describe('theIncomeCategory', () => {
    it('canBeRenamedButNotRemoved', () => {
      const renamed = run(empty, {
        kind: CATEGORY_COMMAND.renameCategory,
        id: INCOME_CATEGORY_ID,
        name: 'Pay and other',
      });
      expect(renamed.categories[0]?.name).toBe('Pay and other');
      expect(
        refusal(renamed, { kind: CATEGORY_COMMAND.removeCategory, id: INCOME_CATEGORY_ID }),
      ).toEqual({
        code: CATEGORY_FAILURE.incomeProtected,
      });
    });
  });

  describe('categoryWithBadInput', () => {
    it('refusesEmptyNamesDuplicatesAndUnknowns', () => {
      expect(
        refusal(empty, {
          kind: CATEGORY_COMMAND.addCategory,
          id: categoryId(1),
          name: ' ',
          parentId: null,
        }),
      ).toEqual({ code: FAILURE.nameEmpty });
      expect(
        refusal(empty, {
          kind: CATEGORY_COMMAND.addCategory,
          id: INCOME_CATEGORY_ID,
          name: 'X',
          parentId: null,
        }),
      ).toEqual({ code: FAILURE.duplicateId });
      expect(
        refusal(empty, { kind: CATEGORY_COMMAND.renameCategory, id: categoryId(9), name: 'X' }),
      ).toEqual({
        code: CATEGORY_FAILURE.unknownCategory,
      });
      expect(
        refusal(empty, {
          kind: CATEGORY_COMMAND.renameCategory,
          id: INCOME_CATEGORY_ID,
          name: ' ',
        }),
      ).toEqual({ code: FAILURE.nameEmpty });
      expect(refusal(empty, { kind: CATEGORY_COMMAND.removeCategory, id: categoryId(9) })).toEqual({
        code: CATEGORY_FAILURE.unknownCategory,
      });
    });
  });
});

describe('applyTemplate', () => {
  const ids = (): (() => string) => {
    let n = 0;
    return () => `eeeeeeee-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`;
  };
  const simple = instantiateTemplate('simple', ids());
  const apply = (categories: readonly Category[]): Command => ({
    kind: CATEGORY_COMMAND.applyTemplate,
    categories,
  });

  describe('aTemplateOnAModelWithOtherCategories', () => {
    it('replacesThemAndUndoRestoresThem', () => {
      const edited = run(
        run(empty, {
          kind: CATEGORY_COMMAND.addCategory,
          id: categoryId(1),
          name: 'Mine',
          parentId: null,
        }),
        {
          kind: CATEGORY_COMMAND.addCategory,
          id: categoryId(2),
          name: 'Sub',
          parentId: categoryId(1),
        },
      );
      const result = applyCommand(edited, apply(simple), noContext);
      expect(result.ok && result.value.model.categories).toEqual(simple);
      if (result.ok) {
        const undone = applyChangeSet(
          result.value.model,
          invertChangeSet(result.value.changeSet),
          SHIPPED_REGISTRY,
        );
        expect(undone).toEqual(edited);
      }
    });
  });

  describe('aTemplateThatRenamesIncome', () => {
    it('isUndoneToTheOldName', () => {
      const renamed = simple.map((category) =>
        category.id === INCOME_CATEGORY_ID ? { ...category, name: 'Pay and other' } : category,
      );
      const result = applyCommand(empty, apply(renamed), noContext);
      expect(result.ok && result.value.model.categories[0]?.name).toBe('Pay and other');
      if (result.ok) {
        const undone = applyChangeSet(
          result.value.model,
          invertChangeSet(result.value.changeSet),
          SHIPPED_REGISTRY,
        );
        expect(undone).toEqual(empty);
      }
    });

    it('keepsIncomeInPlaceWithTheNewName', () => {
      const renamed = simple.map((category) =>
        category.id === INCOME_CATEGORY_ID ? { ...category, name: ' Pay and other ' } : category,
      );
      const model = run(empty, apply(renamed));
      expect(model.categories[0]).toEqual({
        id: INCOME_CATEGORY_ID,
        name: 'Pay and other',
        parentId: null,
        isArchived: false,
      });
    });
  });

  describe('aSetThatIsNotSound', () => {
    it('isRefusedAndChangesNothing', () => {
      const withoutIncome = simple.filter((category) => category.id !== INCOME_CATEGORY_ID);
      expect(refusal(empty, apply(withoutIncome))).toEqual({
        code: CATEGORY_FAILURE.incomeProtected,
      });
      const blank = simple.map((category, at) =>
        at === 1 ? { ...category, name: ' ' } : category,
      );
      expect(refusal(empty, apply(blank))).toEqual({ code: FAILURE.nameEmpty });
      const twice = [...simple, ...simple.slice(1, 2)];
      expect(refusal(empty, apply(twice))).toEqual({ code: FAILURE.duplicateId });
      const orphan = [
        ...simple,
        { id: categoryId(9), name: 'Lost', parentId: categoryId(8), isArchived: false },
      ];
      expect(refusal(empty, apply(orphan))).toEqual({ code: CATEGORY_FAILURE.invalidParent });
      const deep = [
        ...simple,
        { id: categoryId(9), name: 'Deep', parentId: simple[1]?.id ?? null, isArchived: false },
      ];
      const third = [
        ...deep,
        { id: categoryId(10), name: 'Deeper', parentId: categoryId(9), isArchived: false },
      ];
      expect(refusal(empty, apply(third))).toEqual({ code: CATEGORY_FAILURE.invalidParent });
    });
  });

  describe('editsAfterApplyingATemplate', () => {
    it('renameAddAndRemoveWorkAtBothLevelsAndIncomeStays', () => {
      const named = (name: string): Category | undefined =>
        simple.find((category) => category.name === name);
      const [income, housing, food, groceries] = [
        named('Income'),
        named('Housing'),
        named('Food'),
        named('Groceries'),
      ];
      let model = run(empty, apply(simple));
      model = run(model, {
        kind: CATEGORY_COMMAND.renameCategory,
        id: housing?.id ?? categoryId(0),
        name: 'Home',
      });
      model = run(model, {
        kind: CATEGORY_COMMAND.addCategory,
        id: categoryId(20),
        name: 'Rent',
        parentId: housing?.id ?? null,
      });
      model = run(model, {
        kind: CATEGORY_COMMAND.removeCategory,
        id: groceries?.id ?? categoryId(0),
      });
      model = run(model, { kind: CATEGORY_COMMAND.removeCategory, id: food?.id ?? categoryId(0) });
      const names = model.categories.map((category) => category.name);
      expect(names).toContain('Home');
      expect(names).toContain('Rent');
      expect(names).not.toContain('Groceries');
      expect(names).not.toContain('Food');
      expect(
        refusal(model, { kind: CATEGORY_COMMAND.removeCategory, id: income?.id ?? categoryId(0) }),
      ).toEqual({ code: CATEGORY_FAILURE.incomeProtected });
    });
  });
});

describe('archiveCategory', () => {
  describe('withATarget', () => {
    it('movesRulesAndOpenLinesAndLeavesLockedOnes', () => {
      const merged = run(used, archive(groceries, travel), contextWith([NOVEMBER]));
      expect(merged.rules.map((rule) => [rule.categoryId, rule.isDisabled])).toEqual([
        [travel, false],
      ]);
      expect(categoryOf(merged, SHOP.grocerDecember)).toBe(travel);
      expect(categoryOf(merged, SHOP.grocerNovember)).toBe(groceries);
    });

    it('keepsWhoSetEachLine', () => {
      const merged = run(run(used, archive(groceries, dining)), archive(dining, travel));
      expect(linesOf(merged, SHOP.grocerDecember)[0]?.setBy).toBe(CATEGORY_SET_BY.rule);
      expect(linesOf(merged, SHOP.cafeDecember)[0]?.setBy).toBe(CATEGORY_SET_BY.manual);
    });
  });

  describe('withNoTarget', () => {
    it('uncategorizesOpenLinesAndSwitchesItsRulesOff', () => {
      const archived = run(used, archive(groceries));
      expect(archived.rules.map((rule) => rule.isDisabled)).toEqual([true]);
      expect(linesOf(archived, SHOP.grocerDecember)[0]).toMatchObject({
        categoryId: null,
        setBy: CATEGORY_SET_BY.none,
        ruleId: null,
      });
    });
  });

  describe('aMainCategory', () => {
    it('takesItsSubcategoriesWithIt', () => {
      const merged = run(used, archive(food, travel));
      expect(archivedIn(merged)).toEqual([food, groceries, dining]);
      expect(categoryOf(merged, SHOP.cafeDecember)).toBe(travel);
    });
  });

  describe('aCategoryOrTargetThatCannotBeUsed', () => {
    it('isRefusedWithTheReason', () => {
      const archived = run(used, archive(travel));
      const why = (command: Command): string => refusal(archived, command).code;
      expect(why(archive(INCOME_CATEGORY_ID))).toBe(CATEGORY_FAILURE.incomeProtected);
      expect(why(archive(inventedCategoryId(99)))).toBe(CATEGORY_FAILURE.unknownCategory);
      expect(why(archive(travel))).toBe(CATEGORY_FAILURE.categoryArchived);
      expect(why(archive(dining, travel))).toBe(CATEGORY_FAILURE.invalidTarget);
      expect(why(archive(dining, dining))).toBe(CATEGORY_FAILURE.invalidTarget);
      expect(why(archive(food, groceries))).toBe(CATEGORY_FAILURE.invalidTarget);
    });
  });
});

describe('unarchiveCategory', () => {
  describe('anArchivedCategory', () => {
    it('canBeUsedAgainWithItsRulesStillOffAndLinesUnchanged', () => {
      const archived = run(used, archive(groceries));
      const back = run(archived, unarchive(groceries));
      expect(archivedIn(back)).toEqual([]);
      expect(back.rules).toEqual(archived.rules);
      expect(back.transactions).toEqual(archived.transactions);
      const chosen = run(back, {
        kind: LINE_COMMAND.setLineCategory,
        line: lineOf(SHOP.grocerDecember),
        categoryId: groceries,
      });
      expect(categoryOf(chosen, SHOP.grocerDecember)).toBe(groceries);
    });
  });

  describe('aSubcategoryOfAnArchivedMainOne', () => {
    it('bringsTheMainOneBackToo', () => {
      expect(archivedIn(run(run(used, archive(food)), unarchive(dining)))).toEqual([groceries]);
    });
  });

  describe('aMainCategory', () => {
    it('leavesItsSubcategoriesArchived', () => {
      const back = run(run(used, archive(food)), unarchive(food));
      expect(archivedIn(back)).toEqual([groceries, dining]);
    });
  });

  describe('aCategoryThatIsCurrentOrUnknown', () => {
    it('isRefusedWithTheReason', () => {
      expect(refusal(used, unarchive(dining))).toEqual({ code: FAILURE.notArchived });
      expect(refusal(used, unarchive(inventedCategoryId(99)))).toEqual({
        code: CATEGORY_FAILURE.unknownCategory,
      });
    });
  });
});

describe('addCategory', () => {
  describe('underAnArchivedOne', () => {
    it('isRefused', () => {
      const command: Command = {
        kind: CATEGORY_COMMAND.addCategory,
        id: inventedCategoryId(5),
        name: 'Trains',
        parentId: travel,
      };
      expect(refusal(run(used, archive(travel)), command)).toEqual({
        code: CATEGORY_FAILURE.categoryArchived,
      });
    });
  });
});

describe('removeCategory', () => {
  describe('aCategoryWhoseSubcategoryIsUsed', () => {
    it('isRefusedSoNoLineLosesItsCategory', () => {
      expect(refusal(used, { kind: CATEGORY_COMMAND.removeCategory, id: food })).toEqual({
        code: CATEGORY_FAILURE.categoryInUse,
      });
    });
  });
});
