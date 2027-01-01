// ------------------------------
// open-budget-modules.tsx
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Follows which modules are active in the open budget, and starts and stops them with it. */

import { useEffect, type ReactElement, type ReactNode } from 'react';

import { ModulesProvider, useActiveModules } from '../module-host/active-modules.js';
import type { ModuleStart, UiRegistry } from '../module-host/ui-module-host.js';
import type { BudgetDocument } from '../session/budget-document.js';
import { useOpenBudget } from './use-open-budget.js';

/**
 * Give the app below the active modules. With no budget open nothing is switched off, so every
 * module takes part and can say what it needs a budget for.
 * @param props - The registry and the app.
 * @param props.registry - What every module the app has adds.
 * @param props.children - The app.
 * @returns The app with its modules.
 */
export function OpenBudgetModules(props: {
  readonly registry: UiRegistry;
  readonly children: ReactNode;
}): ReactElement {
  const { registry, children } = props;
  const open = useOpenBudget();
  return (
    <ModulesProvider
      registry={registry}
      active={open === null ? registry.names : open.document.activeModules()}
    >
      {open !== null && <StartedModules document={open.document} />}
      {children}
    </ModulesProvider>
  );
}

/**
 * Keeps each active module started on the open budget.
 * @param props - The open budget.
 * @param props.document - The document.
 * @returns Nothing that shows.
 */
function StartedModules(props: { readonly document: BudgetDocument }): ReactElement {
  return (
    <>
      {useActiveModules().starts.map(({ key, start }) => (
        <StartedModule key={key} start={start} document={props.document} />
      ))}
    </>
  );
}

/**
 * Starts a module when it is added to the page and stops it when it goes.
 * @param props - The module and the open budget.
 * @param props.start - Starts the module.
 * @param props.document - The document.
 * @returns Nothing.
 */
function StartedModule(props: {
  readonly start: ModuleStart;
  readonly document: BudgetDocument;
}): null {
  const { start, document } = props;
  useEffect(() => start(document), [start, document]);
  return null;
}
