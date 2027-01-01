// ------------------------------
// ui-module-host.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Starts the modules' user interface: each module registers what it adds to the app with
 * a host, which collects it. The host knows no module.
 */

import type { ComponentType } from 'react';

import type { Account, BudgetModel, Command, Id } from '@folio/core';

import type { StateMove } from '../app/app-state.js';
import type { ModulePageId, PageDefinition } from '../app/pages.js';
import type { ModuleFieldId } from '../app/test-ids.js';
import type { BudgetDocument, RefusalEvent } from '../session/budget-document.js';
import type { AppIconName } from '../ui/fluent/index.js';
import type { ModuleSettingsSection } from '../settings/settings-section.js';
import type {
  AccountInput,
  AccountSettingsInput,
  ModuleSetupStep,
  SetupModules,
} from '../setup/setup-draft.js';
import type { ModuleScreenProps } from '../setup/steps/step-props.js';

/** A setup screen of a module, with its heading and what it shows. */
export interface ModuleSetupScreen extends Omit<ModuleSetupStep, 'module'> {
  readonly title: string;
  readonly component: ComponentType<ModuleScreenProps>;
}

/** What a card on an account's detail view is given. */
export interface AccountCardProps {
  readonly model: BudgetModel;
  readonly account: Account;
  /** An archived account is read-only. */
  readonly isArchived: boolean;
  /** Runs a command; a refusal shows on the account's own card, whose title then takes focus. */
  readonly onCommand: (command: Command) => void;
}

/** A card of a module, with a key of its own. */
export interface ModuleAccountCard {
  readonly key: string;
  readonly module: string;
  readonly component: ComponentType<AccountCardProps>;
}

/** What a module's part of the account form is given. */
export interface AccountFieldsProps {
  readonly input: AccountInput;
  readonly onChange: (next: AccountInput) => void;
  /** Submits the form, as Enter does in its own fields. */
  readonly onEnter: () => void;
  /** Why the module refused the account; undefined when it did not. */
  readonly error: string | undefined;
  /** Names the test id of one of the module's fields. */
  readonly fieldId: ModuleFieldId;
}

/** What a module asks and keeps about an account, with its fields in the account form. */
export interface ModuleAccountForm extends AccountSettingsInput {
  /** The text fields, shown beside the account's name. */
  readonly Fields: ComponentType<AccountFieldsProps>;
  /** The choices, shown under the form's fields. */
  readonly Choices: ComponentType<AccountFieldsProps>;
}

/** A collapsed section of the account detail view; facts with the same id share one. */
export interface AccountFactSection {
  readonly testId: string;
  readonly title: string;
}

/** A fact a module shows about an account on the Accounts page. */
export interface AccountFact {
  readonly key: string;
  readonly title: string;
  readonly testId: string;
  /** The collapsed section it goes in; null puts it in the list and the detail view's own facts. */
  readonly section: AccountFactSection | null;
  readonly valueOf: (model: BudgetModel, accountId: Id<'Account'>) => string;
}

/** A page of a module. */
export interface ModulePage extends PageDefinition {
  readonly id: ModulePageId;
}

/** A command of a module. */
export interface ModuleMenuCommand {
  readonly id: string;
  readonly label: string;
  readonly icon: AppIconName;
  /** What choosing it changes. */
  readonly run: StateMove;
  /** The id of its button in the command bar. */
  readonly testId: string;
}

/** Starts something that runs beside the screens, such as a listener; returns what stops it. */
export type ModuleStart = (document: BudgetDocument) => () => void;

/** The places in the user interface a module can add itself to. */
export interface UiModuleHost {
  /** A screen of the setup dialog, shown while the module is on. */
  readonly addSetupScreen: (screen: ModuleSetupScreen) => void;
  /** What the module asks and keeps about an account. */
  readonly joinAccounts: (settings: Omit<ModuleAccountForm, 'module'>) => void;
  /** A fact about each account on the Accounts page. */
  readonly addAccountFact: (fact: AccountFact) => void;
  /** A card under an account's own on its detail view, shown while the module is on. */
  readonly addAccountCard: (component: ComponentType<AccountCardProps>) => void;
  /** A layer the app draws over every page, such as a dialog; it shows nothing until needed. */
  readonly addDialog: (component: ComponentType) => void;
  /** A page of the module, at its fixed place in the navigation (H1.4). */
  readonly addPage: (page: ModulePage) => void;
  /** A command of the module, in the menu and the command bar (H1.5, H1.14). */
  readonly addMenuCommand: (command: ModuleMenuCommand) => void;
  /** A section of the Settings page, shown while the module is on in the open budget. */
  readonly addSettingsSection: (section: ModuleSettingsSection) => void;
  /** Runs while the module is active in the open budget, and is stopped when it no longer is. */
  readonly whenActive: (start: ModuleStart) => void;
  /** Why an account the module holds records of cannot be deleted, in words. */
  readonly explainHeldAccount: (text: string) => void;
  /** What the module logs when a command on the open budget is refused. */
  readonly logRefusals: (eventOf: RefusalEvent) => void;
}

/** A module's user interface: the name its core half has, its label, and how it registers. */
export interface UiModule {
  readonly name: string;
  /** What the person sees it called. */
  readonly label: string;
  readonly register: (host: UiModuleHost) => void;
}

/** A dialog of a module, with a key of its own. */
export interface ModuleDialog {
  readonly key: string;
  readonly module: string;
  readonly component: ComponentType;
}

/** What the started modules added. */
export interface UiRegistry extends SetupModules {
  /** The modules a new budget can switch on, in order. */
  readonly offered: readonly { readonly name: string; readonly label: string }[];
  readonly steps: readonly (ModuleSetupScreen & { readonly module: string })[];
  readonly accounts: readonly ModuleAccountForm[];
  readonly accountFacts: readonly (AccountFact & { readonly module: string })[];
  readonly accountCards: readonly ModuleAccountCard[];
  readonly dialogs: readonly ModuleDialog[];
  readonly starts: readonly {
    readonly key: string;
    readonly module: string;
    readonly start: ModuleStart;
  }[];
  /** Why a module holds an account, by the module's name. */
  readonly heldAccountTexts: ReadonlyMap<string, string>;
  readonly refusalEvents: readonly RefusalEvent[];
  readonly pages: readonly (ModulePage & { readonly module: string })[];
  readonly menuCommands: readonly (ModuleMenuCommand & { readonly module: string })[];
  readonly settingsSections: readonly (ModuleSettingsSection & { readonly module: string })[];
}

/**
 * Start the modules' user interface, in order.
 * @param modules - The modules.
 * @returns What they added.
 * @throws {RangeError} When two setup screens, settings sections, pages or menu commands have the
 * same id, which is a bug.
 */
export function startUiModules(modules: readonly UiModule[]): UiRegistry {
  const steps: UiRegistry['steps'][number][] = [];
  const accounts: ModuleAccountForm[] = [];
  const accountFacts: UiRegistry['accountFacts'][number][] = [];
  const accountCards: ModuleAccountCard[] = [];
  const dialogs: ModuleDialog[] = [];
  const pages: UiRegistry['pages'][number][] = [];
  const menuCommands: UiRegistry['menuCommands'][number][] = [];
  const refusalEvents: RefusalEvent[] = [];
  const starts: UiRegistry['starts'][number][] = [];
  const heldAccountTexts = new Map<string, string>();
  const settingsSections: UiRegistry['settingsSections'][number][] = [];
  for (const { name, register } of modules) {
    register({
      addSetupScreen: (screen) => {
        if (steps.some((step) => step.id === screen.id)) {
          throw new RangeError(`Setup screen ${screen.id} is registered twice`);
        }
        steps.push({ ...screen, module: name });
      },
      joinAccounts: (settings) => {
        accounts.push({ ...settings, module: name });
      },
      addAccountFact: (fact) => {
        accountFacts.push({ ...fact, module: name });
      },
      addAccountCard: (component) => {
        accountCards.push({
          key: `${name}-${String(accountCards.length)}`,
          module: name,
          component,
        });
      },
      addDialog: (component) => {
        dialogs.push({ key: `${name}-${String(dialogs.length)}`, module: name, component });
      },
      addSettingsSection: (section) => {
        if (settingsSections.some(({ module, id }) => module === name && id === section.id)) {
          throw new RangeError(`Settings section ${section.id} is registered twice`);
        }
        settingsSections.push({ ...section, module: name });
      },
      addPage: (page) => {
        if (pages.some(({ id }) => id === page.id)) {
          throw new RangeError(`Page ${page.id} is registered twice`);
        }
        pages.push({ ...page, module: name });
      },
      addMenuCommand: (command) => {
        if (menuCommands.some(({ id }) => id === command.id)) {
          throw new RangeError(`Menu command ${command.id} is registered twice`);
        }
        menuCommands.push({ ...command, module: name });
      },
      whenActive: (start) => {
        starts.push({ key: `${name}-${String(starts.length)}`, module: name, start });
      },
      explainHeldAccount: (text) => {
        heldAccountTexts.set(name, text);
      },
      logRefusals: (eventOf) => {
        refusalEvents.push(eventOf);
      },
    });
  }
  return {
    offered: modules.map(({ name, label }) => ({ name, label })),
    names: modules.map(({ name }) => name),
    steps,
    accounts,
    accountFacts,
    accountCards,
    dialogs,
    starts,
    heldAccountTexts,
    settingsSections,
    refusalEvents,
    pages,
    menuCommands,
  };
}

/**
 * Keep what some modules add. Refusal logs stay whole: only a module's own commands are logged by
 * it.
 * @param registry - What the modules add.
 * @param names - The modules to keep.
 * @returns What those modules add.
 */
export function onlyModules(registry: UiRegistry, names: readonly string[]): UiRegistry {
  const keep = <T extends { readonly module: string }>(added: readonly T[]): readonly T[] =>
    added.filter(({ module }) => names.includes(module));
  return {
    ...registry,
    names: registry.names.filter((name) => names.includes(name)),
    steps: keep(registry.steps),
    accounts: keep(registry.accounts),
    accountFacts: keep(registry.accountFacts),
    accountCards: keep(registry.accountCards),
    dialogs: keep(registry.dialogs),
    starts: keep(registry.starts),
    pages: keep(registry.pages),
    menuCommands: keep(registry.menuCommands),
    settingsSections: keep(registry.settingsSections),
  };
}
