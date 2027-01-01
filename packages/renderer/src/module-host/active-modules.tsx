// ------------------------------
// active-modules.tsx
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Gives every component what the modules add, so no screen imports or filters a registry. */

import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from 'react';

import { onlyModules, type UiRegistry } from './ui-module-host.js';

/** What the modules add: all of them, and the ones that act on the open budget. */
interface ShownModules {
  readonly all: UiRegistry;
  readonly active: UiRegistry;
}

const ModulesContext = createContext<ShownModules | null>(null);

/**
 * Make the modules available to the components below.
 * @param props - The registry, the active modules and the tree that uses them.
 * @param props.registry - What every module the app has adds.
 * @param props.active - The names of the active modules.
 * @param props.children - The tree.
 * @returns The provider element.
 */
export function ModulesProvider(props: {
  readonly registry: UiRegistry;
  readonly active: readonly string[];
  readonly children: ReactNode;
}): ReactElement {
  const { registry, active } = props;
  // The names arrive in a new list on each change of the budget, and rarely differ.
  const key = active.join();
  const shown = useMemo<ShownModules>(
    () => ({ all: registry, active: onlyModules(registry, key.split(',')) }),
    [registry, key],
  );
  return <ModulesContext.Provider value={shown}>{props.children}</ModulesContext.Provider>;
}

/**
 * @returns What the modules add.
 * @throws {Error} When used outside a `ModulesProvider`.
 */
function useModules(): ShownModules {
  const shown = useContext(ModulesContext);
  if (shown === null) {
    throw new Error('The modules must be read inside a ModulesProvider');
  }
  return shown;
}

/**
 * Read what the active modules add. Nearly every screen wants this one.
 * @returns What they add to the user interface.
 */
export function useActiveModules(): UiRegistry {
  return useModules().active;
}

/**
 * Read what every module the app has adds, on or off: for setup, which offers them.
 * @returns What they add to the user interface.
 */
export function useAllModules(): UiRegistry {
  return useModules().all;
}
