// ------------------------------
// automation.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { fixedClock, localDate } from '@folio/core';
import { SHIPPED_REGISTRY } from '@folio/core/startup';
import { createMockHost } from '@folio/host-api';
import { afterEach, describe, expect, it } from 'vitest';

import { SAVE_STATUS } from '../session/budget-document.js';
import { createDocumentController } from '../session/document-controller.js';
import { createHostSession } from '../session/host-session.js';
import { UI_REGISTRY } from '../ui-startup.js';
import { initialAppState, createAppStore, showOpenFile } from './app-state.js';
import { buildSnapshot, installAutomation } from './automation.js';
import { shownPages } from './pages.js';

const ALL = shownPages(UI_REGISTRY.pages);
const clock = fixedClock(localDate('2026-11-13'));

afterEach(() => {
  document.body.innerHTML = '';
  delete document.documentElement.dataset['theme'];
});

describe('buildSnapshot', () => {
  describe('noDialogAndNothingFocused', () => {
    it('describesTheShellAndAClosedDialog', () => {
      const snapshot = buildSnapshot(initialAppState(clock), document, null, ALL);
      expect(snapshot).toMatchObject({
        ready: false,
        page: 'overview',
        title: 'Overview',
        theme: { preference: 'system', effective: 'light' },
        shell: { fileName: null, unsaved: false, saveStatus: null },
        dialog: { open: false, title: null, focusInside: false },
      });
      expect(snapshot.shell.navItems).toEqual([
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

  describe('anOpenBudgetWithChanges', () => {
    it('reportsItsNameTheStatusAndThatItIsUnsaved', () => {
      const state = showOpenFile(initialAppState(clock), 'Plan.folio');
      expect(buildSnapshot(state, document, SAVE_STATUS.unsaved, ALL).shell).toMatchObject({
        fileName: 'Plan.folio',
        unsaved: true,
        saveStatus: SAVE_STATUS.unsaved,
      });
    });
  });

  describe('aDarkRootElement', () => {
    it('reportsTheDarkEffectiveTheme', () => {
      document.documentElement.dataset['theme'] = 'dark';
      expect(buildSnapshot(initialAppState(clock), document, null, ALL).theme.effective).toBe(
        'dark',
      );
    });
  });

  describe('anOpenDialogWithFocusInside', () => {
    it('reportsItsTitleAndTheFocus', () => {
      document.body.innerHTML = `
        <div role="dialog" aria-labelledby="t"><h2 id="t">Reset settings?</h2>
        <button aria-label="Cancel">x</button></div>`;
      document.querySelector('button')?.focus();
      const snapshot = buildSnapshot(initialAppState(clock), document, null, ALL);
      expect(snapshot.dialog).toEqual({ open: true, title: 'Reset settings?', focusInside: true });
      expect(snapshot.focus).toEqual({ tag: 'button', role: null, label: 'Cancel' });
    });
  });

  describe('anOpenDialogWithFocusOutside', () => {
    it('reportsFocusNotInside', () => {
      document.body.innerHTML = `<button id="o">Outside</button><div role="dialog"></div>`;
      document.getElementById('o')?.focus();
      expect(buildSnapshot(initialAppState(clock), document, null, ALL).dialog.focusInside).toBe(
        false,
      );
    });
  });
});

describe('installAutomation', () => {
  describe('aStore', () => {
    it('putsAHookOnTheWindowThatKnowsOnlyThePagesShown', async () => {
      const store = createAppStore(clock);
      installAutomation(
        window,
        store,
        createDocumentController(
          createHostSession(createMockHost(), SHIPPED_REGISTRY),
          SHIPPED_REGISTRY,
          [],
        ),
        UI_REGISTRY,
      );
      const hook = window.__folio;
      expect(hook).toBeDefined();
      hook?.navigate('accounts');
      expect(hook?.getState().page).toBe('accounts');
      hook?.navigate('rules');
      expect(hook?.getState()).toMatchObject({
        page: 'accounts',
        shell: { navItems: ['Overview', 'Accounts', 'Settings'] },
      });
      await expect(hook?.settled()).resolves.toBeUndefined();
    });
  });
});
