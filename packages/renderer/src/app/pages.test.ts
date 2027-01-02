// ------------------------------
// pages.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { UI_REGISTRY } from '../ui-startup.js';
import { APP_PAGES, isFooterPage, isPageId, shownPages, type PageDefinition } from './pages.js';

describe('shownPages', () => {
  const titles = (pages: readonly PageDefinition[]): readonly string[] =>
    shownPages(pages).map(({ title }) => title);

  describe('noModulePages', () => {
    it('listsTheAppsOwnWithSettingsLast', () => {
      expect(titles([])).toEqual(['Overview', 'Accounts', 'Settings']);
    });
  });

  describe('modulePages', () => {
    it('takeTheirFixedPlaceWhateverOrderTheyCameIn', () => {
      expect(titles([...UI_REGISTRY.pages].reverse())).toEqual([
        'Overview',
        'Transactions',
        'Reporting',
        'Net worth',
        'Accounts',
        'Rules & categories',
        'Settings',
      ]);
    });
  });
});

describe('isFooterPage', () => {
  describe('everyPage', () => {
    it('isOnlySettings', () => {
      expect(shownPages(UI_REGISTRY.pages).filter(isFooterPage)).toEqual([APP_PAGES.settings]);
    });
  });
});

describe('isPageId', () => {
  describe('aPageId', () => {
    it('returnsTrue', () => {
      expect(isPageId('net-worth')).toBe(true);
    });
  });

  describe('somethingElse', () => {
    it('returnsFalse', () => {
      expect(isPageId('close')).toBe(false);
      expect(isPageId('')).toBe(false);
      expect(isPageId(undefined)).toBe(false);
    });
  });
});
