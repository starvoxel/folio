// ------------------------------
// page-router.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Picks the screen for the current page: the app's own, a module's, or a placeholder. */

import type { ComponentType, ReactElement } from 'react';

import { isAppPage, PAGES, type AppPageId, type PageId } from '../app/pages.js';
import { useAllModules } from '../module-host/active-modules.js';
import { AccountsPage } from './accounts-page.js';
import { PlaceholderPage } from './placeholder-page.js';
import { SettingsPage } from './settings-page.js';

const APP_SCREENS: Readonly<Record<AppPageId, ComponentType>> = {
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
  const { page } = props;
  const { pages } = useAllModules();
  const Screen = isAppPage(page) ? APP_SCREENS[page] : pages.get(page);
  return Screen === undefined ? <PlaceholderPage page={PAGES[page]} /> : <Screen />;
}
