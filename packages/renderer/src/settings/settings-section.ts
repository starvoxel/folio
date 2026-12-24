// ------------------------------
// settings-section.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What a section of the Settings page is given, and how a plan registers one. */

import type { ReactElement } from 'react';

import type { BudgetModel, Command, CommandFailure, IdSource, MODULE } from '@folio/core';

/** What a section that changes the open budget is given. */
export interface BudgetSectionProps {
  readonly model: BudgetModel;
  /** Supplies the ids of what the section adds. */
  readonly ids: IdSource;
  /** Runs a command on the open budget; returns why it was refused, or null. */
  readonly onCommand: (command: Command) => CommandFailure | null;
}

/** Where a section's settings are kept (AD-11). */
export const SETTINGS_HOME = { machine: 'machine', budget: 'budget' } as const;

/** One section: a card, or a few, on the Settings page. */
export type SettingsSection =
  | {
      readonly id: string;
      /** Shown always. */
      readonly home: typeof SETTINGS_HOME.machine;
      readonly component: () => ReactElement;
    }
  | {
      readonly id: string;
      /** Shown while a budget is open that has `module` switched on. */
      readonly home: typeof SETTINGS_HOME.budget;
      readonly module: (typeof MODULE)[keyof typeof MODULE];
      readonly component: (props: BudgetSectionProps) => ReactElement;
    };
