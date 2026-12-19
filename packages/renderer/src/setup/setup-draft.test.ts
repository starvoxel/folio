// ------------------------------
// setup-draft.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  applyCommand,
  createBudget,
  fixedClock,
  INCOME_CATEGORY_ID,
  localDate,
  MODULE,
  SHIPPED_REGISTRY,
  yearMonth,
  type BudgetModel,
  type CommandContext,
  type IdSource,
} from '@folio/core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  ACCOUNT_INPUT_FAILURE,
  CATEGORY_INPUT_FAILURE,
  SETUP_STEP_ID,
  accountCommands,
  accountFromInput,
  accountInputOf,
  addDraftAccount,
  addDraftCategory,
  canGoNext,
  chooseTemplate,
  draftToCommands,
  finishCurrent,
  goBack,
  goNext,
  initialDraft,
  removeDraftAccount,
  removeDraftCategory,
  renameDraftCategory,
  replaceDraftAccount,
  setCategoryEnabled,
  setModule,
  setName,
  stepsOf,
  type AccountInput,
  type DraftAccount,
  type SetupDraft,
} from './setup-draft.js';

const clock = fixedClock(localDate('2026-11-27'));
const MONTH = yearMonth('2026-11');
const context: CommandContext = {
  lockedMonths: [],
  accountHasTransactions: () => false,
  modulesReferencing: () => [],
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

const CHEQUING: AccountInput = {
  name: 'Everyday',
  type: 'chequing',
  provider: 'RBC',
  balanceText: '1250.50',
  includeInAnalysis: null,
};

/**
 * @param draft - A draft.
 * @returns The model its commands make from a new budget.
 */
function build(draft: SetupDraft): BudgetModel {
  let model = createBudget(draft.name, clock, draft.modules);
  for (const command of draftToCommands(draft)) {
    const outcome = applyCommand(model, command, context);
    if (!outcome.ok) {
      throw new Error(`Refused: ${command.kind} ${outcome.error.code}`);
    }
    model = outcome.value.model;
  }
  return model;
}

/**
 * @param draft - A draft.
 * @param input - The account.
 * @returns The draft with the account added.
 */
function withAccount(draft: SetupDraft, input: AccountInput = CHEQUING): SetupDraft {
  const account = accountFromInput(input, draft.modules.includes(MODULE.household), idsFrom('a'));
  if (!account.ok) {
    throw new Error('The account was refused');
  }
  return addDraftAccount(draft, account.value);
}

describe('initialDraft', () => {
  describe('defaultState', () => {
    it('namesTheBudgetForTheYearOfTheMonthShown', () => {
      expect(initialDraft(yearMonth('2031-04')).name).toContain('2031');
    });

    it('startsOnTheFirstScreenWithBothModulesOn', () => {
      const draft = initialDraft(MONTH);
      expect([draft.step, draft.modules]).toEqual([
        SETUP_STEP_ID.basics,
        [MODULE.household, MODULE.networth],
      ]);
    });
  });
});

describe('stepsOf', () => {
  describe('householdOn', () => {
    it('listsEveryScreenOnceInTheOrderOfTheDialog', () => {
      expect(stepsOf(initialDraft(MONTH))).toEqual([
        SETUP_STEP_ID.basics,
        SETUP_STEP_ID.accounts,
        SETUP_STEP_ID.categories,
        SETUP_STEP_ID.import,
      ]);
    });
  });

  describe('householdOff', () => {
    it('leavesOutTheCategoriesScreen', () => {
      const draft = setModule(initialDraft(MONTH), MODULE.household, false);
      expect(stepsOf(draft)).not.toContain(SETUP_STEP_ID.categories);
    });
  });
});

describe('goNext', () => {
  describe('aBlankName', () => {
    it('staysOnTheFirstScreen', () => {
      const draft = setName(initialDraft(MONTH), '  ');
      expect([canGoNext(draft), goNext(draft)]).toEqual([false, draft]);
    });
  });

  describe('aNamedBudget', () => {
    it('movesOnAndRemembersTheScreenWasFinished', () => {
      const next = goNext(initialDraft(MONTH));
      expect([next.step, next.finished]).toEqual([SETUP_STEP_ID.accounts, [SETUP_STEP_ID.basics]]);
    });
  });

  describe('theAccountsScreenWithNoAccount', () => {
    it('staysOnTheAccountsScreen', () => {
      const draft = goNext(initialDraft(MONTH));
      expect([canGoNext(draft), goNext(draft)]).toEqual([false, draft]);
    });
  });

  describe('theAccountsScreenWithAnAccount', () => {
    it('movesOnToTheNextScreen', () => {
      expect(goNext(withAccount(goNext(initialDraft(MONTH)))).step).toBe(SETUP_STEP_ID.categories);
    });
  });

  describe('theLastScreen', () => {
    it('changesNothing', () => {
      const last = { ...initialDraft(MONTH), step: SETUP_STEP_ID.import };
      expect(goNext(last)).toBe(last);
    });
  });
});

describe('goBack', () => {
  describe('theSecondScreen', () => {
    it('returnsToTheFirstAndKeepsWhatWasEntered', () => {
      const draft = withAccount(goNext(initialDraft(MONTH)));
      expect(goBack(draft).accounts).toHaveLength(1);
    });
  });

  describe('theFirstScreen', () => {
    it('changesNothing', () => {
      const draft = initialDraft(MONTH);
      expect(goBack(draft)).toBe(draft);
    });
  });
});

describe('addDraftAccount', () => {
  describe('aCheckedAccount', () => {
    it('addsItAfterTheOthers', () => {
      const draft = withAccount(withAccount(initialDraft(MONTH)), { ...CHEQUING, name: 'Savings' });
      expect(draft.accounts.map((account) => account.name)).toEqual(['Everyday', 'Savings']);
    });
  });
});

describe('accountFromInput', () => {
  describe('aValidAccount', () => {
    it('trimsTheTextAndReadsTheBalanceInCents', () => {
      const result = accountFromInput({ ...CHEQUING, name: ' Everyday ' }, true, idsFrom('a'));
      expect(result.ok && [result.value.name, result.value.startingBalance]).toEqual([
        'Everyday',
        125_050,
      ]);
    });
  });

  describe('emptyName', () => {
    it('isRefused', () => {
      const result = accountFromInput({ ...CHEQUING, name: ' ' }, true, idsFrom('a'));
      expect(!result.ok && result.error).toBe(ACCOUNT_INPUT_FAILURE.nameEmpty);
    });
  });

  describe('blankBalance', () => {
    it('leavesTheBalanceEmpty', () => {
      const result = accountFromInput({ ...CHEQUING, balanceText: ' ' }, true, idsFrom('a'));
      expect(result.ok && result.value.startingBalance).toBeNull();
    });
  });

  describe('aBalanceThatIsNotANumber', () => {
    it('isRefused', () => {
      const result = accountFromInput({ ...CHEQUING, balanceText: 'twelve' }, true, idsFrom('a'));
      expect(!result.ok && result.error).toBe(ACCOUNT_INPUT_FAILURE.balanceInvalid);
    });
  });

  describe('anOtherAccountWithNoChoiceAndHouseholdOn', () => {
    it('isRefused', () => {
      const result = accountFromInput({ ...CHEQUING, type: 'other' }, true, idsFrom('a'));
      expect(!result.ok && result.error).toBe(ACCOUNT_INPUT_FAILURE.choiceRequired);
    });
  });

  describe('anOtherAccountWithNoChoiceAndHouseholdOff', () => {
    it('isAccepted', () => {
      const result = accountFromInput({ ...CHEQUING, type: 'other' }, false, idsFrom('a'));
      expect(result.ok && result.value.includeInAnalysis).toBeNull();
    });
  });
});

describe('accountCommands', () => {
  /**
   * @param household - Whether the budget has Household on.
   * @param input - The account typed.
   * @returns The model after the account's commands run on a new budget.
   */
  function modelWith(household: boolean, input: AccountInput = CHEQUING): BudgetModel {
    const account = accountFromInput(input, household, idsFrom('a'));
    if (!account.ok) {
      throw new Error('The account was refused');
    }
    const modules = household ? [MODULE.household, MODULE.networth] : [MODULE.networth];
    return accountCommands(account.value, household).reduce(
      (model, command) => {
        const outcome = applyCommand(model, command, context);
        if (!outcome.ok) {
          throw new Error(`Refused: ${command.kind} ${outcome.error.code}`);
        }
        return outcome.value.model;
      },
      createBudget('Plan', clock, modules),
    );
  }

  describe('householdOn', () => {
    it('addsTheAccountWithItsStartingBalanceAndProvider', () => {
      const model = modelWith(true);
      expect([
        model.accounts[0]?.startingBalance?.amount,
        model.householdAccounts[0]?.provider,
      ]).toEqual([125_050, 'RBC']);
    });
  });

  describe('householdOff', () => {
    it('addsTheAccountWithNoHouseholdSettings', () => {
      const model = modelWith(false);
      expect([model.accounts.length, model.householdAccounts]).toEqual([1, []]);
    });
  });

  describe('blankBalance', () => {
    it('addsTheAccountWithNoStartingBalance', () => {
      const model = modelWith(true, { ...CHEQUING, balanceText: '' });
      expect(model.accounts[0]?.startingBalance).toBeNull();
    });
  });
});

describe('removeDraftAccount', () => {
  describe('anAccountInTheList', () => {
    it('takesItOut', () => {
      const draft = withAccount(initialDraft(MONTH));
      const [account] = draft.accounts;
      expect(account && removeDraftAccount(draft, account.id).accounts).toEqual([]);
    });
  });
});

describe('replaceDraftAccount', () => {
  /**
   * @param seed - One hexadecimal digit for the account's id.
   * @param name - The account name.
   * @returns An account made from the chequing input.
   */
  function made(seed: string, name: string): DraftAccount {
    const account = accountFromInput({ ...CHEQUING, name }, true, idsFrom(seed));
    if (!account.ok) {
      throw new Error('The account was refused');
    }
    return account.value;
  }
  const draft = addDraftAccount(
    addDraftAccount(initialDraft(MONTH), made('a', 'Everyday')),
    made('b', 'Savings'),
  );

  describe('anAccountInTheList', () => {
    it('putsTheEditedAccountInItsPlace', () => {
      const edited = replaceDraftAccount(draft, made('a', 'Renamed'));
      expect(edited.accounts.map((account) => account.name)).toEqual(['Renamed', 'Savings']);
    });
  });

  describe('anUnknownId', () => {
    it('leavesTheAccountsUnchanged', () => {
      expect(replaceDraftAccount(draft, made('f', 'Stranger')).accounts).toEqual(draft.accounts);
    });
  });
});

describe('accountInputOf', () => {
  describe('anAccountMadeFromInput', () => {
    it('givesBackInputThatMakesTheSameAccount', () => {
      fc.assert(
        fc.property(
          fc.constantFrom('', '-'),
          fc.integer({ min: 0, max: 1_000_000 }),
          fc.integer({ min: 0, max: 99 }),
          fc.constantFrom('chequing', 'savings', 'creditCard', 'other'),
          fc.boolean(),
          (sign, whole, cents, accountType, analysis) => {
            const input: AccountInput = {
              ...CHEQUING,
              type: accountType,
              balanceText: `${sign}${String(whole)}.${String(cents).padStart(2, '0')}`,
              includeInAnalysis: analysis,
            };
            const first = accountFromInput(input, true, idsFrom('a'));
            const again =
              first.ok && accountFromInput(accountInputOf(first.value), true, idsFrom('a'));
            expect(again !== false && again.ok && again.value).toEqual(first.ok && first.value);
          },
        ),
      );
    });
  });

  describe('noBalanceEntered', () => {
    it('leavesTheBalanceTextBlank', () => {
      const draft = withAccount(initialDraft(MONTH), { ...CHEQUING, balanceText: '' });
      const [account] = draft.accounts;
      expect(account && accountInputOf(account).balanceText).toBe('');
    });
  });
});

describe('categoryReview', () => {
  const start = chooseTemplate(initialDraft(MONTH), 'detailed', idsFrom('c'));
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
            expect(() => build(draft)).not.toThrow();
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

describe('draftToCommands', () => {
  describe('aFinishedSetup', () => {
    it('makesAModelWithTheAccountsCategoriesAndRecordedSteps', () => {
      const draft = finishCurrent(
        goNext(
          goNext(chooseTemplate(withAccount(goNext(initialDraft(MONTH))), 'simple', idsFrom('c'))),
        ),
      );
      const model = build(draft);
      expect([
        model.accounts.map((account) => account.name),
        model.categories.length > 1,
        model.settings.setup.completedSteps,
      ]).toEqual([['Everyday'], true, ['accounts', 'categories', 'import']]);
    });
  });

  describe('householdSwitchedOffAfterTheCategoriesScreen', () => {
    it('doesNotRecordTheCategoriesStep', () => {
      const finished = finishCurrent(
        goNext(chooseTemplate(withAccount(goNext(initialDraft(MONTH))), 'simple', idsFrom('c'))),
      );
      const model = build(setModule(finished, MODULE.household, false));
      expect(model.settings.setup.completedSteps).not.toContain('categories');
    });
  });

  describe('closedOnTheFirstScreen', () => {
    it('recordsNoStepAndLeavesOnlyIncome', () => {
      const model = build(initialDraft(MONTH));
      expect([model.settings.setup.completedSteps, model.categories.map((c) => c.id)]).toEqual([
        [],
        [INCOME_CATEGORY_ID],
      ]);
    });
  });

  describe('onlyNetWorthOn', () => {
    it('makesAFileWithNoHouseholdSettingsOrCategories', () => {
      const draft = withAccount(setModule(initialDraft(MONTH), MODULE.household, false));
      const model = build(draft);
      expect([model.householdAccounts, model.categories, model.settings.enabledModules]).toEqual([
        [],
        [],
        [MODULE.networth],
      ]);
    });
  });

  describe('aCategoryScreenWithEverythingSwitchedOff', () => {
    it('stillKeepsIncome', () => {
      const draft = chooseTemplate(initialDraft(MONTH), 'simple', idsFrom('c'));
      const allOff = draft.categories.reduce(
        (current, category) => setCategoryEnabled(current, category.id, false),
        draft,
      );
      expect(build(allOff).categories.map((category) => category.id)).toContain(INCOME_CATEGORY_ID);
    });
  });
});
