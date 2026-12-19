// ------------------------------
// page-router.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Picks the screen for the current page. */

import type { ReactElement } from 'react';

import type { PageId } from '../app/pages.js';
import { PAGES } from '../app/pages.js';
import { AccountsPage } from './accounts-page.js';
import { PlaceholderPage } from './placeholder-page.js';
import { SettingsPage } from './settings-page.js';

const SCREENS: Readonly<Record<PageId, () => ReactElement>> = {
  overview: () => <PlaceholderPage page={PAGES.overview} />,
  transactions: () => <PlaceholderPage page={PAGES.transactions} />,
  reporting: () => <PlaceholderPage page={PAGES.reporting} />,
  'net-worth': () => <PlaceholderPage page={PAGES['net-worth']} />,
  accounts: () => <AccountsPage />,
  rules: () => <PlaceholderPage page={PAGES.rules} />,
  settings: () => <SettingsPage />,
};

/**
 * Pick the screen for a page.
 * @param props - The page to show.
 * @param props.page - The page id.
 * @returns The screen element.
 */
export function PageRouter(props: { readonly page: PageId }): ReactElement {
  return SCREENS[props.page]();
}
