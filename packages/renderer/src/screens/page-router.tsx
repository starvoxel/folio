// ------------------------------
// page-router.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Picks the screen for the current page: the app's own, a module's, or a placeholder. */

import type { ComponentType, ReactElement } from 'react';

import type { CurrentPage } from '../app/use-current-page.js';
import { APP_PAGES, type PageId } from '../app/pages.js';
import { AccountsPage } from './accounts-page.js';
import { PlaceholderPage } from './placeholder-page.js';
import { SettingsPage } from './settings-page.js';

const APP_SCREENS: ReadonlyMap<PageId, ComponentType> = new Map([
  [APP_PAGES.accounts.id, AccountsPage],
  [APP_PAGES.settings.id, SettingsPage],
]);

/**
 * Pick the screen for a page.
 * @param props - The page to show, with the ref for its heading.
 * @returns The screen element.
 */
export function PageRouter(props: CurrentPage): ReactElement {
  const { page } = props;
  const Screen = page.component ?? APP_SCREENS.get(page.id);
  return Screen === undefined ? (
    <PlaceholderPage page={page} headingRef={props.headingRef} />
  ) : (
    <Screen />
  );
}
