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
  SHIPPED_REGISTRY,
  yearMonth,
  type BudgetModel,
  type CommandContext,
  type IdSource,
  type TemplateId,
  HOUSEHOLD_MODULE,
  NETWORTH_MODULE,
} from '@folio/core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  ACCOUNT_INPUT_FAILURE,
  SETUP_STEP_ID,
  accountCommands,
  accountFromInput,
  accountInputOf,
  addDraftAccount,
  canGoNext,
  draftToCommands,
  finishCurrent,
  goBack,
  goNext,
  initialDraft,
  removeDraftAccount,
  replaceDraftAccount,
  setModule,
  setName,
  stepsOf,
  type AccountInput,
  type DraftAccount,
  type SetupDraft,
} from './setup-draft.js';
import { HOUSEHOLD_TEXT } from '../modules/household/messages.js';
import {
  CATEGORIES_STEP,
  chooseTemplate,
  setCategoryEnabled,
} from '../modules/household/setup-categories.js';
import { IMPORT_STEP } from '../modules/household/register.js';
import { UI_REGISTRY } from '../ui-startup.js';

const clock = fixedClock(localDate('2026-11-27'));
const MONTH = yearMonth('2026-11');
const context: CommandContext = {
  lockedMonths: [],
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
  balanceText: '1250.50',
  household: { provider: 'RBC' },
};

/**
 * @param draft - A draft.
 * @returns The model its commands make from a new budget.
 */
function build(draft: SetupDraft): BudgetModel {
  let model = createBudget(draft.name, clock, draft.modules);
  for (const command of draftToCommands(draft, UI_REGISTRY)) {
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
  const account = accountFromInput(input, UI_REGISTRY, draft.modules, idsFrom('a'));
  if (!account.ok) {
    throw new Error('The account was refused');
  }
  return addDraftAccount(draft, account.value);
}

/**
 * @param draft - A draft.
 * @param template - A category set.
 * @param ids - Supplies the categories' ids.
 * @returns The draft with the set chosen.
 */
function withTemplate(draft: SetupDraft, template: TemplateId, ids: IdSource): SetupDraft {
  return { ...draft, household: chooseTemplate(template, ids) };
}

describe('initialDraft', () => {
  describe('defaultState', () => {
    it('namesTheBudgetForTheYearOfTheMonthShown', () => {
      expect(initialDraft(yearMonth('2031-04'), UI_REGISTRY).name).toContain('2031');
    });

    it('startsOnTheFirstScreenWithBothModulesOn', () => {
      const draft = initialDraft(MONTH, UI_REGISTRY);
      expect([draft.step, draft.modules]).toEqual([
        SETUP_STEP_ID.basics,
        [HOUSEHOLD_MODULE, NETWORTH_MODULE],
      ]);
    });
  });
});

describe('stepsOf', () => {
  describe('householdOn', () => {
    it('listsEveryScreenOnceInTheOrderOfTheDialog', () => {
      expect(stepsOf(initialDraft(MONTH, UI_REGISTRY), UI_REGISTRY)).toEqual([
        SETUP_STEP_ID.basics,
        SETUP_STEP_ID.accounts,
        CATEGORIES_STEP,
        IMPORT_STEP,
      ]);
    });
  });

  describe('householdOff', () => {
    it('leavesOutTheCategoriesScreen', () => {
      const draft = setModule(initialDraft(MONTH, UI_REGISTRY), HOUSEHOLD_MODULE, false);
      expect(stepsOf(draft, UI_REGISTRY)).not.toContain(CATEGORIES_STEP);
    });
  });
});

describe('goNext', () => {
  describe('aBlankName', () => {
    it('staysOnTheFirstScreen', () => {
      const draft = setName(initialDraft(MONTH, UI_REGISTRY), '  ');
      expect([canGoNext(draft, UI_REGISTRY), goNext(draft, UI_REGISTRY)]).toEqual([false, draft]);
    });
  });

  describe('aNamedBudget', () => {
    it('movesOnAndRemembersTheScreenWasFinished', () => {
      const next = goNext(initialDraft(MONTH, UI_REGISTRY), UI_REGISTRY);
      expect([next.step, next.finished]).toEqual([SETUP_STEP_ID.accounts, [SETUP_STEP_ID.basics]]);
    });
  });

  describe('theAccountsScreenWithNoAccount', () => {
    it('staysOnTheAccountsScreen', () => {
      const draft = goNext(initialDraft(MONTH, UI_REGISTRY), UI_REGISTRY);
      expect([canGoNext(draft, UI_REGISTRY), goNext(draft, UI_REGISTRY)]).toEqual([false, draft]);
    });
  });

  describe('theAccountsScreenWithAnAccount', () => {
    it('movesOnToTheNextScreen', () => {
      expect(
        goNext(withAccount(goNext(initialDraft(MONTH, UI_REGISTRY), UI_REGISTRY)), UI_REGISTRY)
          .step,
      ).toBe(CATEGORIES_STEP);
    });
  });

  describe('theLastScreen', () => {
    it('changesNothing', () => {
      const last = { ...initialDraft(MONTH, UI_REGISTRY), step: IMPORT_STEP };
      expect(goNext(last, UI_REGISTRY)).toBe(last);
    });
  });
});

describe('goBack', () => {
  describe('theSecondScreen', () => {
    it('returnsToTheFirstAndKeepsWhatWasEntered', () => {
      const draft = withAccount(goNext(initialDraft(MONTH, UI_REGISTRY), UI_REGISTRY));
      expect(goBack(draft, UI_REGISTRY).accounts).toHaveLength(1);
    });
  });

  describe('theFirstScreen', () => {
    it('changesNothing', () => {
      const draft = initialDraft(MONTH, UI_REGISTRY);
      expect(goBack(draft, UI_REGISTRY)).toBe(draft);
    });
  });
});

describe('addDraftAccount', () => {
  describe('aCheckedAccount', () => {
    it('addsItAfterTheOthers', () => {
      const draft = withAccount(withAccount(initialDraft(MONTH, UI_REGISTRY)), {
        ...CHEQUING,
        name: 'Savings',
      });
      expect(draft.accounts.map((account) => account.name)).toEqual(['Everyday', 'Savings']);
    });
  });
});

describe('accountFromInput', () => {
  describe('aValidAccount', () => {
    it('trimsTheTextAndReadsTheBalanceInCents', () => {
      const result = accountFromInput(
        { ...CHEQUING, name: ' Everyday ' },
        UI_REGISTRY,
        UI_REGISTRY.names,
        idsFrom('a'),
      );
      expect(result.ok && [result.value.name, result.value.startingBalance]).toEqual([
        'Everyday',
        125_050,
      ]);
    });
  });

  describe('emptyName', () => {
    it('isRefused', () => {
      const result = accountFromInput(
        { ...CHEQUING, name: ' ' },
        UI_REGISTRY,
        UI_REGISTRY.names,
        idsFrom('a'),
      );
      expect(!result.ok && result.error).toBe(ACCOUNT_INPUT_FAILURE.nameEmpty);
    });
  });

  describe('blankBalance', () => {
    it('leavesTheBalanceEmpty', () => {
      const result = accountFromInput(
        { ...CHEQUING, balanceText: ' ' },
        UI_REGISTRY,
        UI_REGISTRY.names,
        idsFrom('a'),
      );
      expect(result.ok && result.value.startingBalance).toBeNull();
    });
  });

  describe('aBalanceThatIsNotANumber', () => {
    it('isRefused', () => {
      const result = accountFromInput(
        { ...CHEQUING, balanceText: 'twelve' },
        UI_REGISTRY,
        UI_REGISTRY.names,
        idsFrom('a'),
      );
      expect(!result.ok && result.error).toBe(ACCOUNT_INPUT_FAILURE.balanceInvalid);
    });
  });

  describe('anOtherAccountWithNoChoiceAndHouseholdOn', () => {
    it('isRefused', () => {
      const result = accountFromInput(
        { ...CHEQUING, type: 'other' },
        UI_REGISTRY,
        UI_REGISTRY.names,
        idsFrom('a'),
      );
      expect(!result.ok && result.error).toEqual({
        module: HOUSEHOLD_MODULE,
        message: HOUSEHOLD_TEXT.analysisMissing,
      });
    });
  });

  describe('anOtherAccountWithNoChoiceAndHouseholdOff', () => {
    it('isAccepted', () => {
      const result = accountFromInput(
        { ...CHEQUING, type: 'other' },
        UI_REGISTRY,
        [],
        idsFrom('a'),
      );
      expect(result.ok && result.value.type).toBe('other');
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
    const account = accountFromInput(
      input,
      UI_REGISTRY,
      household ? UI_REGISTRY.names : [],
      idsFrom('a'),
    );
    if (!account.ok) {
      throw new Error('The account was refused');
    }
    const modules = household ? [HOUSEHOLD_MODULE, NETWORTH_MODULE] : [NETWORTH_MODULE];
    return accountCommands(account.value, UI_REGISTRY, household ? UI_REGISTRY.names : []).reduce(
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
      const draft = withAccount(initialDraft(MONTH, UI_REGISTRY));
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
    const account = accountFromInput(
      { ...CHEQUING, name },
      UI_REGISTRY,
      UI_REGISTRY.names,
      idsFrom(seed),
    );
    if (!account.ok) {
      throw new Error('The account was refused');
    }
    return account.value;
  }
  const draft = addDraftAccount(
    addDraftAccount(initialDraft(MONTH, UI_REGISTRY), made('a', 'Everyday')),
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
              household: { includeInAnalysis: analysis },
            };
            const first = accountFromInput(input, UI_REGISTRY, UI_REGISTRY.names, idsFrom('a'));
            const again =
              first.ok &&
              accountFromInput(
                accountInputOf(first.value),
                UI_REGISTRY,
                UI_REGISTRY.names,
                idsFrom('a'),
              );
            expect(again !== false && again.ok && again.value).toEqual(first.ok && first.value);
          },
        ),
      );
    });
  });

  describe('noBalanceEntered', () => {
    it('leavesTheBalanceTextBlank', () => {
      const draft = withAccount(initialDraft(MONTH, UI_REGISTRY), { ...CHEQUING, balanceText: '' });
      const [account] = draft.accounts;
      expect(account && accountInputOf(account).balanceText).toBe('');
    });
  });
});

describe('draftToCommands', () => {
  describe('aFinishedSetup', () => {
    it('makesAModelWithTheAccountsCategoriesAndRecordedSteps', () => {
      const draft = finishCurrent(
        goNext(
          goNext(
            withTemplate(
              withAccount(goNext(initialDraft(MONTH, UI_REGISTRY), UI_REGISTRY)),
              'simple',
              idsFrom('c'),
            ),
            UI_REGISTRY,
          ),
          UI_REGISTRY,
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
        goNext(
          withTemplate(
            withAccount(goNext(initialDraft(MONTH, UI_REGISTRY), UI_REGISTRY)),
            'simple',
            idsFrom('c'),
          ),
          UI_REGISTRY,
        ),
      );
      const model = build(setModule(finished, HOUSEHOLD_MODULE, false));
      expect(model.settings.setup.completedSteps).not.toContain('categories');
    });
  });

  describe('closedOnTheFirstScreen', () => {
    it('recordsNoStepAndLeavesOnlyIncome', () => {
      const model = build(initialDraft(MONTH, UI_REGISTRY));
      expect([model.settings.setup.completedSteps, model.categories.map((c) => c.id)]).toEqual([
        [],
        [INCOME_CATEGORY_ID],
      ]);
    });
  });

  describe('onlyNetWorthOn', () => {
    it('makesAFileWithNoHouseholdSettingsOrCategories', () => {
      const draft = withAccount(
        setModule(initialDraft(MONTH, UI_REGISTRY), HOUSEHOLD_MODULE, false),
      );
      const model = build(draft);
      expect([model.householdAccounts, model.categories, model.settings.enabledModules]).toEqual([
        [],
        [],
        [NETWORTH_MODULE],
      ]);
    });
  });

  describe('aCategoryScreenWithEverythingSwitchedOff', () => {
    it('stillKeepsIncome', () => {
      const chosen = chooseTemplate('simple', idsFrom('c'));
      const household = chosen.categories.reduce(
        (current, category) => setCategoryEnabled(current, category.id, false),
        chosen,
      );
      const allOff = { ...initialDraft(MONTH, UI_REGISTRY), household };
      expect(build(allOff).categories.map((category) => category.id)).toContain(INCOME_CATEGORY_ID);
    });
  });
});
