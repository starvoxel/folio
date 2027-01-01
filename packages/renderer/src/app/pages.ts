// ------------------------------
// pages.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The pages the app can have and their order; a module brings the title and screen of its own. */

import type { ComponentType } from 'react';

import type { AppIconName } from '../ui/fluent/index.js';

/** Every page of the app, in navigation order with Settings last. */
export const PAGE_IDS = [
  'overview',
  'transactions',
  'reporting',
  'net-worth',
  'accounts',
  'rules',
  'settings',
] as const;

/** The identifier of a page. */
export type PageId = (typeof PAGE_IDS)[number];

/** A page of the app's own, which shows whether or not a budget is open. */
export type AppPageId = Extract<PageId, 'overview' | 'accounts' | 'settings'>;

/** A page that belongs to a module, and shows while that module is active (H1.4). */
export type ModulePageId = Exclude<PageId, AppPageId>;

/** What the shell needs to know about a page. */
export interface PageDefinition {
  readonly id: PageId;
  /** The page's title: its navigation label and its level-one heading. */
  readonly title: string;
  readonly icon: AppIconName;
  /** What the page shows; a placeholder while absent. */
  readonly component?: ComponentType;
}

/** The title and icon of the app's own pages. */
export const APP_PAGES: Readonly<Record<AppPageId, PageDefinition>> = {
  overview: { id: 'overview', title: 'Overview', icon: 'overview' },
  accounts: { id: 'accounts', title: 'Accounts', icon: 'accounts' },
  settings: { id: 'settings', title: 'Settings', icon: 'settings' },
};

/**
 * Put the app's pages and the modules' in the fixed order (H1.4).
 * @param modulePages - The pages of the active modules.
 * @returns The pages to show, Settings last.
 */
export function shownPages(modulePages: readonly PageDefinition[]): readonly PageDefinition[] {
  const pages = [...Object.values(APP_PAGES), ...modulePages];
  return PAGE_IDS.flatMap((id) => pages.filter((page) => page.id === id));
}

/**
 * @param page - A page.
 * @returns True when it is pinned to the bottom of the navigation pane, as Settings is.
 */
export function isFooterPage(page: PageDefinition): boolean {
  return page.id === APP_PAGES.settings.id;
}

/**
 * Check whether a value names a page.
 * @param value - The value to test.
 * @returns True when it is a page id.
 */
export function isPageId(value: unknown): value is PageId {
  return typeof value === 'string' && (PAGE_IDS as readonly string[]).includes(value);
}
