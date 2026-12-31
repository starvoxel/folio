// ------------------------------
// rule-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  BANK_ACCOUNT,
  CATEGORIZED_BUDGET,
  CATEGORY,
  DECEMBER,
  NOVEMBER,
  SHOP,
  addRule,
  categoryOf,
  lineOf,
  linesOf,
} from '#tests/support/categorized-budget.js';
import { describedAs, inventedCategoryId, inventedRuleId } from '#tests/support/invented-rules.js';
import { contextWith, refusal, run } from '#tests/support/run-command.js';
import type { BudgetModel } from '../../../budget/model.js';
import { applyCommand } from '../../../commands/apply-command.js';
import { GLOBAL_SCOPE, applyChangeSet, invertChangeSet } from '../../../commands/change-set.js';
import { COMMAND_KIND } from '../../../commands/command-kind.js';
import type { Command } from '../../../commands/command.js';
import { FAILURE } from '../../../commands/failure.js';
import { id } from '../../../domain/id.js';
import { money } from '../../../domain/money.js';
import { SHIPPED_REGISTRY } from '../../../startup.js';
import { unwrapResult } from '../../../support/result.js';
import { CATEGORY_COMMAND, CATEGORY_FAILURE } from '../category-commands.js';
import { LINE_COMMAND } from '../line-commands.js';
import { PREFERENCE_FAILURE } from '../preference-commands.js';
import { CATEGORY_SET_BY } from '../transaction.js';
import { RULE_COMMAND, RULE_FAILURE, previewRules } from './rule-commands.js';
import { CONDITION_KIND, TEXT_MATCH, type Rule } from './rule.js';

const grocer = describedAs('maple lane');
const withGrocerRule = run(CATEGORIZED_BUDGET, addRule(1, CATEGORY.groceries, [grocer]));

/**
 * @param isDisabled - Whether the rule is switched off.
 * @returns The command that switches rule 1.
 */
function switchOff(isDisabled: boolean): Command {
  return { kind: RULE_COMMAND.setRuleDisabled, id: inventedRuleId(1), isDisabled };
}

/**
 * @param model - A model.
 * @returns The category of each transaction, in the order of `SHOP`.
 */
function categoriesOf(model: BudgetModel): readonly (string | null)[] {
  return Object.values(SHOP).map((shop) => categoryOf(model, shop));
}

describe('addRule', () => {
  describe('aNewRule', () => {
    it('categorizesThePastLinesItFitsAndNamesItself', () => {
      const { groceries } = CATEGORY;
      expect(categoriesOf(withGrocerRule)).toEqual([groceries, groceries, null, null, groceries]);
      expect(linesOf(withGrocerRule, SHOP.grocerDecember)[0]).toEqual({
        amount: money(-10_000),
        categoryId: groceries,
        setBy: CATEGORY_SET_BY.rule,
        ruleId: inventedRuleId(1),
      });
    });

    it('tagsEachLineWithItsMonthAndTheRuleWithNone', () => {
      const { changeSet } = unwrapResult(
        applyCommand(CATEGORIZED_BUDGET, addRule(1, CATEGORY.groceries, [grocer]), contextWith()),
      );
      expect(changeSet.parts.map((part) => part.scope)).toEqual([
        GLOBAL_SCOPE,
        NOVEMBER,
        DECEMBER,
        DECEMBER,
      ]);
      expect(changeSet.touchedMonths).toEqual([NOVEMBER, DECEMBER]);
    });

    it('losesATieToAnOlderRule', () => {
      const model = run(withGrocerRule, addRule(2, CATEGORY.dining, [describedAs('grocer')]));
      expect(categoryOf(model, SHOP.grocerDecember)).toBe(CATEGORY.groceries);
      expect(model.rules.map((rule) => rule.priority)).toEqual([0, 1]);
    });
  });

  describe('aLockedMonth', () => {
    it('keepsItsLinesWhileTheOpenMonthChanges', () => {
      const model = run(
        CATEGORIZED_BUDGET,
        addRule(1, CATEGORY.groceries, [grocer]),
        contextWith([NOVEMBER]),
      );
      expect(categoryOf(model, SHOP.grocerNovember)).toBeNull();
      expect(categoryOf(model, SHOP.grocerDecember)).toBe(CATEGORY.groceries);
    });
  });

  describe('aLineCategorizedByHand', () => {
    it('isLeftAlone', () => {
      const byHand = run(CATEGORIZED_BUDGET, {
        kind: LINE_COMMAND.setLineCategory,
        line: lineOf(SHOP.grocerDecember),
        categoryId: CATEGORY.travel,
      });
      const model = run(byHand, addRule(1, CATEGORY.groceries, [grocer]));
      expect(categoryOf(model, SHOP.grocerDecember)).toBe(CATEGORY.travel);
    });
  });

  describe('aProviderRule', () => {
    it('changesOnlyAccountsUsingThatProfile', () => {
      const model = run(CATEGORIZED_BUDGET, addRule(1, CATEGORY.groceries, [grocer], 'td'));
      expect(categoriesOf(model)).toEqual([null, null, null, null, CATEGORY.groceries]);
    });
  });

  describe('aRuleThatCannotBeSaved', () => {
    it('isRefusedWithTheReason', () => {
      const pattern = describedAs('(', TEXT_MATCH.pattern);
      const account = {
        kind: CONDITION_KIND.account,
        accountId: id<'Account'>('aaaaaaaa-0000-4000-8000-0000000000ff'),
      };
      const archived = run(CATEGORIZED_BUDGET, {
        kind: CATEGORY_COMMAND.archiveCategory,
        id: CATEGORY.travel,
        moveTo: null,
      });
      const why = (command: Command): string => refusal(archived, command).code;
      expect(why(addRule(1, CATEGORY.food, []))).toBe(RULE_FAILURE.invalidRule);
      expect(why(addRule(1, CATEGORY.food, [grocer, grocer]))).toBe(RULE_FAILURE.invalidRule);
      expect(why(addRule(1, CATEGORY.food, [pattern]))).toBe(RULE_FAILURE.invalidPattern);
      expect(why(addRule(1, CATEGORY.food, [account]))).toBe(FAILURE.unknownAccount);
      expect(why(addRule(1, CATEGORY.food, [grocer], 'no-such-bank'))).toBe(
        PREFERENCE_FAILURE.unknownProfile,
      );
      expect(why(addRule(1, inventedCategoryId(99), [grocer]))).toBe(
        CATEGORY_FAILURE.unknownCategory,
      );
      expect(why(addRule(1, CATEGORY.travel, [grocer]))).toBe(CATEGORY_FAILURE.categoryArchived);
      expect(refusal(withGrocerRule, addRule(1, CATEGORY.food, [grocer])).code).toBe(
        FAILURE.duplicateId,
      );
    });
  });
});

describe('editRule', () => {
  const edited = (changes: Partial<Rule>): Command => ({
    ...addRule(1, CATEGORY.groceries, [grocer]),
    kind: RULE_COMMAND.editRule,
    ...changes,
  });

  describe('anotherCategory', () => {
    it('movesTheLinesTheRuleSet', () => {
      const model = run(withGrocerRule, edited({ categoryId: CATEGORY.dining }));
      expect(categoryOf(model, SHOP.grocerDecember)).toBe(CATEGORY.dining);
    });
  });

  describe('conditionsThatFitFewerLines', () => {
    it('uncategorizeTheLinesNoRuleFitsAnyMore', () => {
      const model = run(withGrocerRule, edited({ conditions: [describedAs('#0142')] }));
      expect(categoriesOf(model)).toEqual([CATEGORY.groceries, null, null, null, null]);
    });

    it('giveTheLinesToTheRuleThatFitsNext', () => {
      const both = run(withGrocerRule, addRule(2, CATEGORY.dining, [describedAs('grocer')]));
      const model = run(both, edited({ conditions: [describedAs('#0142')] }));
      expect(linesOf(model, SHOP.grocerDecember)[0]).toMatchObject({
        categoryId: CATEGORY.dining,
        ruleId: inventedRuleId(2),
      });
    });
  });

  describe('aRuleThatIsGone', () => {
    it('isRefused', () => {
      const command = edited({ id: inventedRuleId(9) });
      expect(refusal(withGrocerRule, command)).toEqual({ code: RULE_FAILURE.unknownRule });
    });
  });
});

describe('reorderRules', () => {
  const both = run(withGrocerRule, addRule(2, CATEGORY.dining, [describedAs('grocer')]));
  const order = (...rules: readonly number[]): Command => ({
    kind: RULE_COMMAND.reorderRules,
    ids: rules.map(inventedRuleId),
  });

  describe('twoRulesThatTie', () => {
    it('givesTheLinesToTheOneNowFirst', () => {
      const model = run(both, order(2, 1));
      expect(categoryOf(model, SHOP.grocerDecember)).toBe(CATEGORY.dining);
    });
  });

  describe('aListThatIsNotEveryRuleOnce', () => {
    it('isRefused', () => {
      for (const command of [order(1), order(1, 1), order(1, 2, 3), order(1, 9)]) {
        expect(refusal(both, command)).toEqual({ code: RULE_FAILURE.incompleteOrder });
      }
    });
  });
});

describe('setRuleDisabled', () => {
  describe('aRuleSwitchedOff', () => {
    it('leavesItsLinesAndStopsCategorizing', () => {
      const model = run(withGrocerRule, switchOff(true));
      expect(categoriesOf(model)).toEqual(categoriesOf(withGrocerRule));
      expect(model.rules[0]?.isDisabled).toBe(true);
    });
  });

  describe('aRuleSwitchedOnAgain', () => {
    it('takesTheLinesItWins', () => {
      const off = run(withGrocerRule, switchOff(true));
      const taken = run(off, addRule(2, CATEGORY.dining, [describedAs('grocer')]));
      expect(categoryOf(taken, SHOP.grocerDecember)).toBe(CATEGORY.dining);
      expect(categoryOf(run(taken, switchOff(false)), SHOP.grocerDecember)).toBe(
        CATEGORY.groceries,
      );
    });

    it('isRefusedWhileItsCategoryIsArchived', () => {
      const archived = run(withGrocerRule, {
        kind: CATEGORY_COMMAND.archiveCategory,
        id: CATEGORY.groceries,
        moveTo: null,
      });
      expect(refusal(archived, switchOff(false))).toEqual({
        code: CATEGORY_FAILURE.categoryArchived,
      });
    });
  });

  describe('aRuleThatIsGone', () => {
    it('isRefusedOnAndOff', () => {
      for (const isDisabled of [true, false]) {
        expect(refusal(CATEGORIZED_BUDGET, switchOff(isDisabled))).toEqual({
          code: RULE_FAILURE.unknownRule,
        });
      }
    });
  });
});

describe('deleteRule', () => {
  const deleteFirst: Command = { kind: RULE_COMMAND.deleteRule, id: inventedRuleId(1) };

  describe('aRuleThatCategorizedLines', () => {
    it('leavesTheirCategories', () => {
      const model = run(withGrocerRule, deleteFirst);
      expect(model.rules).toEqual([]);
      expect(model.transactions).toEqual(withGrocerRule.transactions);
    });

    it('stillLeavesThemWhenAnotherRuleIsSavedThatDoesNotFit', () => {
      const deleted = run(withGrocerRule, deleteFirst);
      const model = run(deleted, addRule(2, CATEGORY.travel, [describedAs('transit')]));
      expect(categoryOf(model, SHOP.grocerDecember)).toBe(CATEGORY.groceries);
    });
  });

  describe('aRuleThatIsGone', () => {
    it('isRefused', () => {
      expect(refusal(CATEGORIZED_BUDGET, deleteFirst)).toEqual({ code: RULE_FAILURE.unknownRule });
    });
  });
});

describe('deleteAccount', () => {
  describe('anAccountARuleNames', () => {
    it('takesTheRuleWithItAndIsUndoneAsOneStep', () => {
      const inTd = { kind: CONDITION_KIND.account, accountId: BANK_ACCOUNT.td };
      const commands = [
        addRule(1, CATEGORY.food, [inTd]),
        addRule(2, CATEGORY.food, [grocer]),
        addRule(3, CATEGORY.food, [grocer, inTd]),
      ];
      const model = commands.reduce<BudgetModel>((held, command) => run(held, command), {
        ...CATEGORIZED_BUDGET,
        transactions: [],
      });
      const deleted = unwrapResult(
        applyCommand(
          model,
          { kind: COMMAND_KIND.deleteAccount, id: BANK_ACCOUNT.td },
          contextWith(),
        ),
      );
      expect(deleted.model.rules.map((rule) => rule.id)).toEqual([inventedRuleId(2)]);
      const undo = invertChangeSet(deleted.changeSet);
      expect(applyChangeSet(deleted.model, undo, SHIPPED_REGISTRY)).toEqual(model);
    });
  });
});

describe('previewRules', () => {
  describe('aDescriptionTooLongForThePattern', () => {
    it('isNotListedAndTheRuleIsReported', () => {
      const [first] = CATEGORIZED_BUDGET.transactions;
      const long = first === undefined ? [] : [{ ...first, description: 'maple'.repeat(101) }];
      const command = addRule(1, CATEGORY.food, [describedAs('maple', TEXT_MATCH.pattern)]);
      expect(
        unwrapResult(previewRules({ ...CATEGORIZED_BUDGET, transactions: long }, command, [])),
      ).toEqual({ lines: [], limited: [inventedRuleId(1)] });
    });
  });

  describe('aRuleNotSavedYet', () => {
    it('listsExactlyTheLinesSavingItChanges', () => {
      const onlyTd = [grocer, { kind: CONDITION_KIND.account, accountId: BANK_ACCOUNT.td }];
      const { lines } = unwrapResult(
        previewRules(CATEGORIZED_BUDGET, addRule(1, CATEGORY.groceries, onlyTd), []),
      );
      expect(lines).toEqual([
        {
          ...lineOf(SHOP.grocerTdDecember),
          before: linesOf(CATEGORIZED_BUDGET, SHOP.grocerTdDecember)[0],
          after: {
            amount: money(-10_000),
            categoryId: CATEGORY.groceries,
            setBy: CATEGORY_SET_BY.rule,
            ruleId: inventedRuleId(1),
          },
        },
      ]);
    });

    it('leavesOutLockedMonths', () => {
      const command = addRule(1, CATEGORY.groceries, [grocer]);
      const { lines } = unwrapResult(previewRules(CATEGORIZED_BUDGET, command, [DECEMBER]));
      expect(lines.map((line) => line.transactionId)).toEqual([
        lineOf(SHOP.grocerNovember).transactionId,
      ]);
    });
  });

  describe('aRuleThatCannotBeSaved', () => {
    it('saysWhy', () => {
      expect(previewRules(CATEGORIZED_BUDGET, addRule(1, CATEGORY.food, []), [])).toEqual({
        ok: false,
        error: { code: RULE_FAILURE.invalidRule },
      });
    });
  });
});
