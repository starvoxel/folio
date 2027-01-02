// ------------------------------
// automation.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The `window.__folio` hook that tests and agents read the page state through (AD-16). It exists
 * only when the app starts with FOLIO_AUTOMATION=1.
 */

import type { ThemePreference } from '@folio/core';

import { SAVE_STATUS, saveStatusOf, type SaveStatus } from '../session/budget-document.js';
import type { DocumentController } from '../session/document-controller.js';
import { navigateTo, type AppState, type AppStore } from './app-state.js';
import { onlyModules, type UiRegistry } from '../module-host/ui-module-host.js';
import { shownPages, type PageDefinition, type PageId } from './pages.js';

/** The page state that tests and agents read as JSON (AD-16). It holds no financial data. */
export interface PageSnapshot {
  readonly ready: boolean;
  readonly page: PageId;
  readonly title: string;
  readonly theme: { readonly preference: ThemePreference; readonly effective: 'light' | 'dark' };
  readonly shell: {
    /** Null while no budget is open. */
    readonly fileName: string | null;
    /** True when the open budget has changes the file does not have, or its last save failed. */
    readonly unsaved: boolean;
    /** What the save indicator shows; null while no budget is open. */
    readonly saveStatus: SaveStatus | null;
    readonly navItems: readonly string[];
  };
  readonly dialog: {
    readonly open: boolean;
    readonly title: string | null;
    readonly focusInside: boolean;
  };
  readonly focus: {
    readonly tag: string;
    readonly role: string | null;
    readonly label: string | null;
  };
}

/** The hook `window.__folio` that exists only when the app was started with FOLIO_AUTOMATION=1. */
export interface AutomationApi {
  /** Read the structured state of the page. */
  getState(): PageSnapshot;
  /** Show a page, as a click on its navigation item would; nothing happens when it has none. */
  navigate(page: PageId): void;
  /** Resolve after React has committed and the browser has painted twice. */
  settled(): Promise<void>;
}

/**
 * Describe the focused element in terms a test can compare.
 * @param doc - The document.
 * @returns The element's tag, role and label.
 */
function describeFocus(doc: Document): PageSnapshot['focus'] {
  const element = doc.activeElement;
  if (element === null) {
    return { tag: 'none', role: null, label: null };
  }
  const label = element.getAttribute('aria-label') ?? element.textContent.trim();
  return {
    tag: element.tagName.toLowerCase(),
    role: element.getAttribute('role'),
    label: label === '' ? null : label,
  };
}

/**
 * Describe the open dialog, if any, and whether focus is inside it.
 * @param doc - The document.
 * @returns The dialog part of the snapshot.
 */
function describeDialog(doc: Document): PageSnapshot['dialog'] {
  const dialog = doc.querySelector('[role="dialog"], [role="alertdialog"]');
  if (dialog === null) {
    return { open: false, title: null, focusInside: false };
  }
  const titleId = dialog.getAttribute('aria-labelledby');
  const title = titleId === null ? null : (doc.getElementById(titleId)?.textContent.trim() ?? null);
  return { open: true, title, focusInside: dialog.contains(doc.activeElement) };
}

/**
 * Build the snapshot from the app state and the document.
 * @param state - The app state.
 * @param doc - The document, for the parts only the page knows (dialog, focus, theme).
 * @param saveStatus - What the save indicator shows; null while no budget is open.
 * @param shown - The pages that show now.
 * @returns The snapshot.
 */
export function buildSnapshot(
  state: AppState,
  doc: Document,
  saveStatus: SaveStatus | null,
  shown: readonly PageDefinition[],
): PageSnapshot {
  const effective = doc.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light';
  return {
    ready: state.ready,
    page: state.page,
    title: shown.find(({ id }) => id === state.page)?.title ?? '',
    theme: { preference: state.themePreference, effective },
    shell: {
      fileName: state.fileName,
      unsaved: saveStatus !== null && saveStatus !== SAVE_STATUS.saved,
      saveStatus,
      navItems: shown.map((page) => page.title),
    },
    dialog: describeDialog(doc),
    focus: describeFocus(doc),
  };
}

/**
 * Put the automation hook on the window. Called only when the host reports automation (AD-16).
 * @param target - The window to extend.
 * @param store - The app state.
 * @param documents - The open budget, for the save status and its active modules.
 * @param registry - What the modules add, for their pages.
 */
export function installAutomation(
  target: Window,
  store: AppStore,
  documents: DocumentController,
  registry: UiRegistry,
): void {
  const shown = (): readonly PageDefinition[] =>
    shownPages(onlyModules(registry, documents.current?.activeModules() ?? []).pages);
  const saveStatus = (): SaveStatus | null => {
    const document = documents.current;
    return document === null ? null : saveStatusOf(document.store.getState());
  };
  const api: AutomationApi = {
    getState: () => buildSnapshot(store.getState(), target.document, saveStatus(), shown()),
    navigate: (page) => {
      if (shown().some(({ id }) => id === page)) {
        store.setState((state) => navigateTo(state, page));
      }
    },
    settled: () =>
      new Promise<void>((resolve) => {
        target.requestAnimationFrame(() => {
          target.requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  };
  Object.defineProperty(target, '__folio', { value: api, configurable: true });
}
