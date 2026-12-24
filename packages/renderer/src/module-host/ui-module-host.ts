// ------------------------------
// ui-module-host.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Starts the modules' user interface: each module registers its label, setup screens and account
 * settings with a host, which collects them. The host knows no module.
 */

import type { ComponentType } from 'react';

import type { IdSource } from '@folio/core';

import type { AccountSettingsInput, ModuleSetupStep, SetupModules } from '../setup/setup-draft.js';
import type { StepProps } from '../setup/steps/step-props.js';

/** A setup screen of a module, with its heading and what it shows. */
export interface ModuleSetupScreen extends Omit<ModuleSetupStep, 'module'> {
  readonly title: string;
  readonly component: ComponentType<StepProps & { readonly ids: IdSource }>;
}

/** The places in the user interface a module can add itself to. */
export interface UiModuleHost {
  /** A screen of the setup dialog, shown while the module is on. */
  readonly addSetupScreen: (screen: ModuleSetupScreen) => void;
  /** What the module asks and keeps about an account. */
  readonly joinAccounts: (settings: Omit<AccountSettingsInput, 'module'>) => void;
}

/** A module's user interface: the name its core half has, its label, and how it registers. */
export interface UiModule {
  readonly name: string;
  /** What the person sees it called. */
  readonly label: string;
  readonly register: (host: UiModuleHost) => void;
}

/** What the started modules added. */
export interface UiRegistry extends SetupModules {
  /** The modules a new budget can switch on, in order. */
  readonly offered: readonly { readonly name: string; readonly label: string }[];
  readonly steps: readonly (ModuleSetupScreen & { readonly module: string })[];
}

/**
 * Start the modules' user interface, in order.
 * @param modules - The modules.
 * @returns What they added.
 * @throws {RangeError} When two screens have the same id, which is a bug.
 */
export function startUiModules(modules: readonly UiModule[]): UiRegistry {
  const steps: UiRegistry['steps'][number][] = [];
  const accounts: AccountSettingsInput[] = [];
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
    });
  }
  return {
    offered: modules.map(({ name, label }) => ({ name, label })),
    names: modules.map(({ name }) => name),
    steps,
    accounts,
  };
}
