// ------------------------------
// register.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Registers the household module's user interface: the categories screen and account settings. */

import { CATEGORY_COMMAND, HOUSEHOLD_MODULE } from '@folio/core';

import type { UiModule } from '../../module-host/ui-module-host.js';
import { chosenCategories, SETUP_STEP_ID } from '../../setup/setup-draft.js';
import { CategoriesStep } from './categories-step.js';

/** The household module's user interface. */
export const householdUi: UiModule = {
  name: HOUSEHOLD_MODULE,
  label: 'Household budget',
  register: (host) => {
    host.addSetupScreen({
      id: 'categories',
      title: 'Choose your categories',
      after: SETUP_STEP_ID.accounts,
      recordedStep: 'categories',
      areRequirementsMet: () => true,
      component: CategoriesStep,
      commandsOf: (draft) => {
        const categories = chosenCategories(draft);
        return categories.length === 0
          ? []
          : [{ kind: CATEGORY_COMMAND.applyTemplate, categories }];
      },
    });
    host.joinAccounts({
      // An `other` account has no default, so the person says whether it counts (S1.4).
      isChoiceMissing: (input) => input.type === 'other' && input.includeInAnalysis === null,
      inputOf: ({ provider, includeInAnalysis }, isOn) => ({
        household: isOn
          ? {
              ...(provider === '' ? {} : { provider }),
              ...(includeInAnalysis === null ? {} : { includeInAnalysis }),
            }
          : null,
      }),
    });
  },
};
