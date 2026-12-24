// ------------------------------
// setup-draft.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The setup dialog's draft: what the person has entered so far, as pure functions that edit it
 * and turn it into the commands that build the file. Nothing here touches the file or the screen.
 */

import {
  CATEGORY_COMMAND,
  COMMAND_KIND,
  INCOME_CATEGORY_ID,
  err,
  firstDayOf,
  instantiateTemplate,
  localDateParts,
  moneyToDecimalString,
  newId,
  ok,
  parseMoney,
  type AccountType,
  type Category,
  type Command,
  type Id,
  type IdSource,
  type Money,
  type Result,
  type SetupStep,
  type TemplateId,
  type YearMonth,
  HOUSEHOLD_MODULE,
  NETWORTH_MODULE,
} from '@folio/core';

/** The screens of the setup dialog, in order. */
export const SETUP_STEP_ID = {
  basics: 'basics',
  accounts: 'accounts',
  categories: 'categories',
  import: 'import',
} as const;

/** One screen of the setup dialog. */
export type SetupStepId = (typeof SETUP_STEP_ID)[keyof typeof SETUP_STEP_ID];

/** What one screen of the dialog is, so a new screen or module is one more entry in the list. */
interface SetupStepDefinition {
  readonly id: SetupStepId;
  /** The module this screen belongs to: it is shown only while that module is on. Null: always. */
  readonly module: string | null;
  /** The step the model records when the screen is finished; null records nothing. */
  readonly recordedStep: SetupStep | null;
  /** Whether the person may leave the screen with Next. */
  readonly areRequirementsMet: (draft: SetupDraft) => boolean;
}

const NOTHING_REQUIRED = (): boolean => true;

/** Every screen, in the order they are shown when all the modules are on. */
const SETUP_STEPS: readonly SetupStepDefinition[] = [
  {
    id: SETUP_STEP_ID.basics,
    module: null,
    recordedStep: null,
    areRequirementsMet: (draft) => draft.name.trim() !== '',
  },
  {
    id: SETUP_STEP_ID.accounts,
    module: null,
    recordedStep: 'accounts',
    // A budget with no account has nothing to import into or close.
    areRequirementsMet: (draft) => draft.accounts.length > 0,
  },
  {
    id: SETUP_STEP_ID.categories,
    module: HOUSEHOLD_MODULE,
    recordedStep: 'categories',
    areRequirementsMet: NOTHING_REQUIRED,
  },
  {
    id: SETUP_STEP_ID.import,
    module: null,
    recordedStep: 'import',
    areRequirementsMet: NOTHING_REQUIRED,
  },
];

/** Why an account could not be added to the draft. */
export const ACCOUNT_INPUT_FAILURE = {
  nameEmpty: 'nameEmpty',
  balanceInvalid: 'balanceInvalid',
  choiceRequired: 'choiceRequired',
} as const;

/** One reason an account could not be added. */
export type AccountInputFailure =
  (typeof ACCOUNT_INPUT_FAILURE)[keyof typeof ACCOUNT_INPUT_FAILURE];

/** Why a category could not be added to the draft. */
export const CATEGORY_INPUT_FAILURE = {
  nameEmpty: 'nameEmpty',
  unknownParent: 'unknownParent',
} as const;

/** One reason a category could not be added. */
export type CategoryInputFailure =
  (typeof CATEGORY_INPUT_FAILURE)[keyof typeof CATEGORY_INPUT_FAILURE];

/** An account the person has entered, not yet in a file. */
export interface DraftAccount {
  readonly id: Id<'Account'>;
  readonly name: string;
  readonly type: AccountType;
  readonly provider: string;
  /** Null when left blank (S1.5). */
  readonly startingBalance: Money | null;
  /** Asked only for the `other` type, which has no default (S1.4). */
  readonly includeInAnalysis: boolean | null;
}

/** A category in the review screen: it can be switched off, renamed or removed before it is used. */
export interface DraftCategory {
  readonly id: Id<'Category'>;
  readonly name: string;
  readonly parentId: Id<'Category'> | null;
  readonly enabled: boolean;
}

/** Everything the dialog holds until the file is made. */
export interface SetupDraft {
  readonly step: SetupStepId;
  /** The screens the person has finished with Next, in the order they were finished. */
  readonly finished: readonly SetupStepId[];
  readonly name: string;
  /** The modules to switch on. */
  readonly modules: readonly string[];
  readonly accounts: readonly DraftAccount[];
  readonly template: TemplateId | null;
  readonly categories: readonly DraftCategory[];
}

/** What the person typed for an account. */
export interface AccountInput {
  readonly name: string;
  readonly type: AccountType;
  readonly provider: string;
  /** Plain decimal text; empty skips the starting balance. */
  readonly balanceText: string;
  readonly includeInAnalysis: boolean | null;
}

/**
 * Make the draft the dialog opens with.
 * @param month - The month the top bar shows; its year names the budget.
 * @returns A draft on the first screen with both shipped modules on.
 */
export function initialDraft(month: YearMonth): SetupDraft {
  return {
    step: SETUP_STEP_ID.basics,
    finished: [],
    name: `Household ${String(localDateParts(firstDayOf(month)).year)}`,
    modules: [HOUSEHOLD_MODULE, NETWORTH_MODULE],
    accounts: [],
    template: null,
    categories: [],
  };
}

/**
 * The screens the dialog shows: those that belong to no module and those whose module is on.
 * @param draft - The draft.
 * @returns The screens in order.
 */
export function stepsOf(draft: SetupDraft): readonly SetupStepId[] {
  return SETUP_STEPS.filter(
    (step) => step.module === null || draft.modules.includes(step.module),
  ).map((step) => step.id);
}

/**
 * Whether the person may leave the current screen with Next: its own requirements are met and
 * another screen follows.
 * @param draft - The draft.
 * @returns False on the last screen, and while the current screen's requirements are not met.
 */
export function canGoNext(draft: SetupDraft): boolean {
  const current = SETUP_STEPS.find((step) => step.id === draft.step);
  const steps = stepsOf(draft);
  return (
    current?.areRequirementsMet(draft) === true && steps.indexOf(draft.step) < steps.length - 1
  );
}

/**
 * Finish the current screen and show the next.
 * @param draft - The draft.
 * @returns The draft on the next screen; unchanged when there is none or the screen is not ready.
 */
export function goNext(draft: SetupDraft): SetupDraft {
  const steps = stepsOf(draft);
  const next = steps[steps.indexOf(draft.step) + 1];
  if (next === undefined || !canGoNext(draft)) {
    return draft;
  }
  return {
    ...draft,
    step: next,
    finished: draft.finished.includes(draft.step)
      ? draft.finished
      : [...draft.finished, draft.step],
  };
}

/**
 * Show the previous screen. What was entered stays.
 * @param draft - The draft.
 * @returns The draft on the previous screen; unchanged on the first.
 */
export function goBack(draft: SetupDraft): SetupDraft {
  const steps = stepsOf(draft);
  const previous = steps[steps.indexOf(draft.step) - 1];
  return previous === undefined ? draft : { ...draft, step: previous };
}

/**
 * Mark the last screen finished, so closing the dialog from it records that step too.
 * @param draft - The draft.
 * @returns The draft with its current screen finished.
 */
export function finishCurrent(draft: SetupDraft): SetupDraft {
  return draft.finished.includes(draft.step)
    ? draft
    : { ...draft, finished: [...draft.finished, draft.step] };
}

/**
 * Name the budget.
 * @param draft - The draft.
 * @param name - What the person typed.
 * @returns The new draft.
 */
export function setName(draft: SetupDraft, name: string): SetupDraft {
  return { ...draft, name };
}

/**
 * Switch a module on or off in the draft.
 * @param draft - The draft.
 * @param module - The module's name.
 * @param on - Whether it is wanted.
 * @returns The new draft; unchanged when it already is that way.
 */
export function setModule(draft: SetupDraft, module: string, on: boolean): SetupDraft {
  if (draft.modules.includes(module) === on) {
    return draft;
  }
  return {
    ...draft,
    modules: on ? [...draft.modules, module] : draft.modules.filter((name) => name !== module),
  };
}

/**
 * Check what the person typed for an account and make the account from it. The setup dialog and
 * the Accounts page both add accounts through this, so they accept and refuse the same input.
 * @param input - What the person typed.
 * @param household - Whether the budget has the Household module on, which asks the S1.4 choice.
 * @param ids - Supplies the account's id.
 * @returns The account, or why it was refused.
 */
export function accountFromInput(
  input: AccountInput,
  household: boolean,
  ids: IdSource,
): Result<DraftAccount, AccountInputFailure> {
  if (input.name.trim() === '') {
    return err(ACCOUNT_INPUT_FAILURE.nameEmpty);
  }
  if (input.type === 'other' && input.includeInAnalysis === null && household) {
    return err(ACCOUNT_INPUT_FAILURE.choiceRequired);
  }
  const balance = input.balanceText.trim();
  const parsed = balance === '' ? ok(null) : parseMoney(balance);
  if (!parsed.ok) {
    return err(ACCOUNT_INPUT_FAILURE.balanceInvalid);
  }
  return ok({
    id: newId<'Account'>(ids),
    name: input.name.trim(),
    type: input.type,
    provider: input.provider.trim(),
    startingBalance: parsed.value,
    includeInAnalysis: input.type === 'other' ? input.includeInAnalysis : null,
  });
}

/**
 * Add an account to the draft.
 * @param draft - The draft.
 * @param account - An account made by `accountFromInput`.
 * @returns The new draft.
 */
export function addDraftAccount(draft: SetupDraft, account: DraftAccount): SetupDraft {
  return { ...draft, accounts: [...draft.accounts, account] };
}

/**
 * Put an edited account in place of the one with its id, keeping its position in the list.
 * @param draft - The draft.
 * @param account - The edited account, carrying the id of the one it replaces.
 * @returns The new draft; unchanged when no account has that id.
 */
export function replaceDraftAccount(draft: SetupDraft, account: DraftAccount): SetupDraft {
  return {
    ...draft,
    accounts: draft.accounts.map((existing) => (existing.id === account.id ? account : existing)),
  };
}

/**
 * What the account form shows to edit an account: the values it was made from.
 * @param account - The account.
 * @returns Its values as the form's text, with a blank balance when none was entered.
 */
export function accountInputOf(account: DraftAccount): AccountInput {
  return {
    name: account.name,
    type: account.type,
    provider: account.provider,
    balanceText:
      account.startingBalance === null ? '' : moneyToDecimalString(account.startingBalance),
    includeInAnalysis: account.includeInAnalysis,
  };
}

/**
 * The commands that put an entered account into a budget: the account, then its starting balance.
 * @param account - The account.
 * @param household - Whether the budget has the Household module on; without it the account gets
 *   no household settings.
 * @returns The commands, in the order to run them.
 */
export function accountCommands(account: DraftAccount, household: boolean): readonly Command[] {
  return [
    {
      kind: COMMAND_KIND.addAccount,
      id: account.id,
      name: account.name,
      type: account.type,
      household: household
        ? {
            ...(account.provider === '' ? {} : { provider: account.provider }),
            ...(account.includeInAnalysis === null
              ? {}
              : { includeInAnalysis: account.includeInAnalysis }),
          }
        : null,
    },
    { kind: COMMAND_KIND.setStartingBalance, id: account.id, entered: account.startingBalance },
  ];
}

/**
 * Take an account out of the draft.
 * @param draft - The draft.
 * @param accountId - The account.
 * @returns The new draft.
 */
export function removeDraftAccount(draft: SetupDraft, accountId: Id<'Account'>): SetupDraft {
  return { ...draft, accounts: draft.accounts.filter((account) => account.id !== accountId) };
}

/**
 * Start the review screen from a template; the earlier choice and its edits are replaced.
 * @param draft - The draft.
 * @param template - The template.
 * @param ids - Supplies the categories' ids.
 * @returns The draft with every category of the template switched on.
 */
export function chooseTemplate(draft: SetupDraft, template: TemplateId, ids: IdSource): SetupDraft {
  return {
    ...draft,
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
  draft: SetupDraft,
  categoryId: Id<'Category'>,
  enabled: boolean,
): SetupDraft {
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
  draft: SetupDraft,
  categoryId: Id<'Category'>,
  name: string,
): SetupDraft {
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
  draft: SetupDraft,
  name: string,
  parentId: Id<'Category'> | null,
  ids: IdSource,
): Result<SetupDraft, CategoryInputFailure> {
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
export function removeDraftCategory(draft: SetupDraft, categoryId: Id<'Category'>): SetupDraft {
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
function chosenCategories(draft: SetupDraft): readonly Category[] {
  return draft.categories
    .filter((category) => category.enabled)
    .map(({ id, name, parentId }) => ({ id, name, parentId }));
}

/**
 * The commands that turn a new budget, created with the draft's modules, into what the draft
 * describes, including the setup steps that were finished, so the ones that were not can be
 * finished later (S1.11).
 * @param draft - The draft.
 * @returns The commands, in the order to run them.
 */
export function draftToCommands(draft: SetupDraft): readonly Command[] {
  const household = draft.modules.includes(HOUSEHOLD_MODULE);
  const accountCommandList = draft.accounts.flatMap((account) =>
    accountCommands(account, household),
  );
  const categories = chosenCategories(draft);
  const shown = stepsOf(draft);
  const recorded = draft.finished
    .filter((step) => shown.includes(step))
    .flatMap((step) => {
      const recordedStep =
        SETUP_STEPS.find((definition) => definition.id === step)?.recordedStep ?? null;
      return recordedStep === null
        ? []
        : [{ kind: COMMAND_KIND.completeSetupStep, step: recordedStep } as const];
    });
  return [
    ...accountCommandList,
    ...(household && categories.length > 0
      ? [{ kind: CATEGORY_COMMAND.applyTemplate, categories } as const]
      : []),
    ...recorded,
  ];
}
