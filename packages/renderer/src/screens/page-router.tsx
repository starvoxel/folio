// ------------------------------
// page-router.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Picks the screen for the current page: the app's own, a module's, or a placeholder. */

import type { ComponentType, ReactElement } from 'react';

import type { PageId } from '../app/pages.js';
import { PAGES } from '../app/pages.js';
import { UI_REGISTRY } from '../ui-startup.js';
import { AccountsPage } from './accounts-page.js';
import { PlaceholderPage } from './placeholder-page.js';
import { SettingsPage } from './settings-page.js';

const APP_SCREENS: Readonly<Partial<Record<PageId, ComponentType>>> = {
  accounts: AccountsPage,
  settings: SettingsPage,
};

/**
 * Pick the screen for a page.
 * @param props - The page to show.
 * @param props.page - The page id.
 * @returns The screen element.
 */
export function PageRouter(props: { readonly page: PageId }): ReactElement {
  const Screen = APP_SCREENS[props.page] ?? UI_REGISTRY.pages.get(props.page);
  return Screen === undefined ? <PlaceholderPage page={PAGES[props.page]} /> : <Screen />;
}
