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
  COMMAND_KIND,
  err,
  firstDayOf,
  localDateParts,
  moneyToDecimalString,
  newId,
  ok,
  parseMoney,
  type AccountType,
  type Command,
  type Id,
  type IdSource,
  type ModuleAccountInput,
  type Money,
  type Result,
  type YearMonth,
} from '@folio/core';

import type { ModuleDrafts } from '../module-host/module-types.js';

/** The setup dialog's own screens, in order; a module adds its screens after one of them. */
export const SETUP_STEP_ID = {
  basics: 'basics',
  accounts: 'accounts',
} as const;

/** One of the dialog's own screens. */
export type OwnSetupStepId = (typeof SETUP_STEP_ID)[keyof typeof SETUP_STEP_ID];

/** What one screen of the dialog is. */
export interface SetupStepDefinition {
  readonly id: string;
  /** Whether the model records that the screen was finished, under its id. */
  readonly isRecorded: boolean;
  /** Whether the person may leave the screen with Next. */
  readonly areRequirementsMet: (draft: SetupDraft) => boolean;
}

/** A screen a module adds, shown only while that module is on. */
export interface ModuleSetupStep extends SetupStepDefinition {
  readonly module: string;
  /** The screen it follows. */
  readonly after: OwnSetupStepId;
  /** What the screen's part of the draft does to the new budget. */
  readonly commandsOf: (draft: SetupDraft) => readonly Command[];
}

/** What a module asks and keeps about an account. */
export interface AccountSettingsInput {
  readonly module: string;
  /** What to tell the person when a choice the module needs is missing; null when none is. */
  readonly problemOf: (input: AccountInput) => string | null;
  /** What the entered account keeps of what the person typed for the module. */
  readonly settledOf: (input: AccountInput) => ModuleAccountInput;
  /** What the setup dialog's list says under the account's name; null for nothing. */
  readonly noteOf: (account: DraftAccount) => string | null;
  /** What the module is told when the account is added; it says so too when it is off. */
  readonly inputOf: (account: DraftAccount, isOn: boolean) => ModuleAccountInput;
}

/** What the modules add to the setup dialog; the app's `UI_REGISTRY` is one. */
export interface SetupModules {
  /** Every module a new budget can switch on. */
  readonly names: readonly string[];
  readonly steps: readonly ModuleSetupStep[];
  readonly accounts: readonly AccountSettingsInput[];
}

/** The dialog's own screens, in the order they are shown. */
const OWN_STEPS: readonly (SetupStepDefinition & { readonly id: OwnSetupStepId })[] = [
  {
    id: SETUP_STEP_ID.basics,
    isRecorded: false,
    areRequirementsMet: (draft) => draft.name.trim() !== '',
  },
  {
    id: SETUP_STEP_ID.accounts,
    isRecorded: true,
    // A budget with no account has nothing to import into or close.
    areRequirementsMet: (draft) => draft.accounts.length > 0,
  },
];

/** Why an account could not be added to the draft. */
export const ACCOUNT_INPUT_FAILURE = {
  nameEmpty: 'nameEmpty',
  balanceInvalid: 'balanceInvalid',
} as const;

/** One reason an account could not be added. */
export type AccountInputFailure =
  (typeof ACCOUNT_INPUT_FAILURE)[keyof typeof ACCOUNT_INPUT_FAILURE];

/** Why a module refuses an account, already in words. */
export interface ModuleAccountProblem {
  readonly module: string;
  readonly message: string;
}

/** An account the person has entered, not yet in a file, with what each module asked. */
export interface DraftAccount extends ModuleAccountInput {
  readonly id: Id<'Account'>;
  readonly name: string;
  readonly type: AccountType;
  /** Null when left blank (S1.5). */
  readonly startingBalance: Money | null;
}

/** Everything the dialog holds until the file is made. */
export interface SetupDraft extends ModuleDrafts {
  readonly step: string;
  /** The screens the person has finished with Next, in the order they were finished. */
  readonly finished: readonly string[];
  readonly name: string;
  /** The modules to switch on. */
  readonly modules: readonly string[];
  readonly accounts: readonly DraftAccount[];
}

/** What the person typed for an account, with what each module asked. */
export interface AccountInput extends ModuleAccountInput {
  readonly name: string;
  readonly type: AccountType;
  /** Plain decimal text; empty skips the starting balance. */
  readonly balanceText: string;
}

/**
 * Make the draft the dialog opens with.
 * @param month - The month the top bar shows; its year names the budget.
 * @param modules - What the modules add.
 * @returns A draft on the first screen with every module on.
 */
export function initialDraft(month: YearMonth, modules: SetupModules): SetupDraft {
  return {
    step: SETUP_STEP_ID.basics,
    finished: [],
    name: `Household ${String(localDateParts(firstDayOf(month)).year)}`,
    modules: modules.names,
    accounts: [],
  };
}

/**
 * @param draft - The draft.
 * @param modules - What the modules add.
 * @returns The screens the dialog shows, in order: its own, and those of the modules that are on.
 */
function shownSteps(draft: SetupDraft, modules: SetupModules): readonly SetupStepDefinition[] {
  return OWN_STEPS.flatMap((own) => [
    own,
    ...modules.steps.filter((step) => step.after === own.id && draft.modules.includes(step.module)),
  ]);
}

/**
 * The screens the dialog shows: its own and those of the modules that are on.
 * @param draft - The draft.
 * @param modules - What the modules add.
 * @returns The screens' ids in order.
 */
export function stepsOf(draft: SetupDraft, modules: SetupModules): readonly string[] {
  return shownSteps(draft, modules).map((step) => step.id);
}

/**
 * @param draft - The draft.
 * @returns The current screen when it is one of the dialog's own, not a module's.
 */
export function ownStepOf(draft: SetupDraft): OwnSetupStepId | undefined {
  return OWN_STEPS.find((step) => step.id === draft.step)?.id;
}

/**
 * @param draft - The draft.
 * @param modules - What the modules add.
 * @returns True when the current screen has what it needs, so the person may go on or finish.
 */
export function isStepReady(draft: SetupDraft, modules: SetupModules): boolean {
  const current = shownSteps(draft, modules).find((step) => step.id === draft.step);
  return current?.areRequirementsMet(draft) === true;
}

/**
 * Whether the person may leave the current screen with Next: its own requirements are met and
 * another screen follows.
 * @param draft - The draft.
 * @param modules - What the modules add.
 * @returns False on the last screen, and while the current screen's requirements are not met.
 */
export function canGoNext(draft: SetupDraft, modules: SetupModules): boolean {
  const steps = stepsOf(draft, modules);
  return isStepReady(draft, modules) && steps.indexOf(draft.step) < steps.length - 1;
}

/**
 * Finish the current screen and show the next.
 * @param draft - The draft.
 * @param modules - What the modules add.
 * @returns The draft on the next screen; unchanged when there is none or the screen is not ready.
 */
export function goNext(draft: SetupDraft, modules: SetupModules): SetupDraft {
  const steps = stepsOf(draft, modules);
  const next = steps[steps.indexOf(draft.step) + 1];
  if (next === undefined || !canGoNext(draft, modules)) {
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
 * @param modules - What the modules add.
 * @returns The draft on the previous screen; unchanged on the first.
 */
export function goBack(draft: SetupDraft, modules: SetupModules): SetupDraft {
  const steps = stepsOf(draft, modules);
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
 * @param modules - What the modules add; one may need a choice.
 * @param enabled - The modules the budget has on.
 * @param ids - Supplies the account's id.
 * @returns The account, or why it was refused.
 */
export function accountFromInput(
  input: AccountInput,
  modules: SetupModules,
  enabled: readonly string[],
  ids: IdSource,
): Result<DraftAccount, AccountInputFailure | ModuleAccountProblem> {
  if (input.name.trim() === '') {
    return err(ACCOUNT_INPUT_FAILURE.nameEmpty);
  }
  for (const { module, problemOf } of modules.accounts) {
    const message = enabled.includes(module) ? problemOf(input) : null;
    if (message !== null) {
      return err({ module, message });
    }
  }
  const balance = input.balanceText.trim();
  const parsed = balance === '' ? ok(null) : parseMoney(balance);
  if (!parsed.ok) {
    return err(ACCOUNT_INPUT_FAILURE.balanceInvalid);
  }
  return ok({
    ...modules.accounts.reduce((all, { settledOf }) => ({ ...all, ...settledOf(input) }), {}),
    type: input.type,
    id: newId<'Account'>(ids),
    name: input.name.trim(),
    startingBalance: parsed.value,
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
  const { startingBalance, ...entered } = account;
  return {
    ...entered,
    balanceText: startingBalance === null ? '' : moneyToDecimalString(startingBalance),
  };
}

/**
 * The commands that put an entered account into a budget: the account, then its starting balance.
 * @param account - The account.
 * @param modules - What the modules add; each says what it keeps about the account.
 * @param enabled - The modules the budget has on.
 * @returns The commands, in the order to run them.
 */
export function accountCommands(
  account: DraftAccount,
  modules: SetupModules,
  enabled: readonly string[],
): readonly Command[] {
  const settings = modules.accounts.map(({ module, inputOf }) =>
    inputOf(account, enabled.includes(module)),
  );
  return [
    {
      ...settings.reduce<ModuleAccountInput>((all, own) => ({ ...all, ...own }), {}),
      kind: COMMAND_KIND.addAccount,
      id: account.id,
      name: account.name,
      type: account.type,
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
 * The commands that turn a new budget, created with the draft's modules, into what the draft
 * describes, including the setup steps that were finished, so the ones that were not can be
 * finished later (S1.11).
 * @param draft - The draft.
 * @param modules - What the modules add.
 * @returns The commands, in the order to run them.
 */
export function draftToCommands(draft: SetupDraft, modules: SetupModules): readonly Command[] {
  const shown = shownSteps(draft, modules);
  const recorded = shown
    .filter((step) => step.isRecorded && draft.finished.includes(step.id))
    .map((step) => ({ kind: COMMAND_KIND.completeSetupStep, step: step.id }) as const);
  return [
    ...draft.accounts.flatMap((account) => accountCommands(account, modules, draft.modules)),
    ...modules.steps
      .filter((step) => draft.modules.includes(step.module))
      .flatMap((step) => step.commandsOf(draft)),
    ...recorded,
  ];
}
