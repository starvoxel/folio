// ------------------------------
// show-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Shows a Settings section over a budget that its commands change, for component tests. */

import { fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactElement } from 'react';

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { applyCommand } from '../../packages/core/src/commands/apply-command.js';
import type { IdSource } from '../../packages/core/src/domain/id.js';
import type { BudgetSectionProps } from '../../packages/renderer/src/settings/settings-section.js';
import { contextWith } from './run-command.js';

/**
 * Show a section.
 * @param section - The section.
 * @param budget - The budget to start with.
 * @param ids - Supplies the ids of what the section adds.
 * @returns A reader of the budget as it is now.
 */
export function showSection(
  section: (props: BudgetSectionProps) => ReactElement,
  budget: BudgetModel,
  ids: IdSource,
): () => BudgetModel {
  const Section = section;
  let current = budget;
  const Host = (): ReactElement => {
    const [model, setModel] = useState(budget);
    return (
      <Section
        model={model}
        ids={ids}
        onCommand={(command) => {
          const applied = applyCommand(current, command, contextWith());
          if (!applied.ok) {
            return applied.error;
          }
          current = applied.value.model;
          setModel(current);
          return null;
        }}
      />
    );
  };
  render(<Host />);
  return () => current;
}

/**
 * Click a control.
 * @param testId - Its test id.
 */
export function click(testId: string): void {
  fireEvent.click(screen.getByTestId(testId));
}

/**
 * Replace the text of a field.
 * @param testId - Its test id.
 * @param value - The new text.
 */
export function type(testId: string, value: string): void {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}
