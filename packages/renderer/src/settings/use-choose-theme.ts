// ------------------------------
// use-choose-theme.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Changes the theme now and keeps the choice on this computer (H1.9). */

import type { ThemePreference } from '@folio/core';

import { useAppServices } from '../app/app-services.js';
import { chooseTheme } from '../app/app-state.js';

/**
 * Give the handler that applies and saves a theme.
 * @returns The handler.
 */
export function useChooseTheme(): (theme: ThemePreference) => void {
  const { host, store } = useAppServices();
  return (theme) => {
    store.setState((current) => chooseTheme(current, theme));
    const save = async (): Promise<void> => {
      try {
        await host.writeSettings({ theme });
      } catch {
        // The choice still applies for this session; the next change tries to save again.
      }
    };
    void save();
  };
}
