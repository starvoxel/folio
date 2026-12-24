// ------------------------------
// settings-section.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** What a section of the Settings page is given, and how a module describes one. */

import type { ReactElement } from 'react';

import type { BudgetModel, Command, CommandFailure, IdSource } from '@folio/core';

/** What a section that changes the open budget is given. */
export interface BudgetSectionProps {
  readonly model: BudgetModel;
  /** Supplies the ids of what the section adds. */
  readonly ids: IdSource;
  /** Runs a command on the open budget; returns why it was refused, or null. */
  readonly onCommand: (command: Command) => CommandFailure | null;
}

/** One section a module adds: a card, or a few, on the Settings page. */
export interface ModuleSettingsSection {
  readonly id: string;
  readonly component: (props: BudgetSectionProps) => ReactElement;
}
