// ------------------------------
// menu-commands.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The hamburger menu entries and the handler that carries out a menu command from either the in-page
 * or the native menu.
 */

import type { MenuCommand } from '@folio/host-api';

import { openSetup } from '../setup/setup-flow.js';
import {
  CLOSE_TARGET,
  isDialogOpen,
  navigateTo,
  openImport,
  requestClose,
  updateSetup,
  type AppStore,
} from './app-state.js';

/** The entries of the hamburger menu, in order (H1.14). */
export const MENU_ENTRIES: readonly { readonly command: MenuCommand; readonly label: string }[] = [
  { command: 'new', label: 'New' },
  { command: 'open', label: 'Open' },
  { command: 'save', label: 'Save' },
  { command: 'closeFile', label: 'Close file' },
  { command: 'undo', label: 'Undo' },
  { command: 'redo', label: 'Redo' },
  { command: 'importCsv', label: 'Import CSV' },
  { command: 'settings', label: 'Settings' },
  { command: 'about', label: 'About' },
];

/** What a menu command does beyond the app state: the open budget's save. */
export interface MenuActions {
  /** Save the open budget now (H1.6.1). */
  readonly save: () => void;
}

type MenuHandler = (store: AppStore, actions: MenuActions) => void;

// Null marks a command whose feature is not built yet; its menu entry and button show disabled.
const MENU_HANDLERS: Readonly<Record<MenuCommand, MenuHandler | null>> = {
  new: (store) => {
    store.setState((state) => (isDialogOpen(state) ? state : updateSetup(state, openSetup)));
  },
  open: null,
  save: (_store, actions) => {
    actions.save();
  },
  saveAs: null,
  // Close file only asks: the close prompt carries it out.
  closeFile: (store) => {
    store.setState((state) => requestClose(state, CLOSE_TARGET.file));
  },
  undo: null,
  redo: null,
  importCsv: (store) => {
    store.setState((state) => openImport(state));
  },
  settings: (store) => {
    store.setState((state) => navigateTo(state, 'settings'));
  },
  about: null,
};

// Commands that change nothing without a budget, so their entry and button are off until one opens.
const NEEDS_OPEN_FILE: ReadonlySet<MenuCommand> = new Set(['importCsv']);

/**
 * Tell whether a menu command can do anything now.
 * @param command - The command.
 * @param hasOpenFile - Whether a budget is open.
 * @returns True when its feature is built and has what it needs.
 */
export function isMenuCommandAvailable(command: MenuCommand, hasOpenFile: boolean): boolean {
  return MENU_HANDLERS[command] !== null && (hasOpenFile || !NEEDS_OPEN_FILE.has(command));
}

/**
 * Carry out a menu command, from the hamburger menu or the host's native menu. A command whose
 * feature is not built yet is ignored.
 * @param store - The app state.
 * @param command - The command to carry out.
 * @param actions - What the commands do to the open budget.
 */
export function handleMenuCommand(
  store: AppStore,
  command: MenuCommand,
  actions: MenuActions,
): void {
  MENU_HANDLERS[command]?.(store, actions);
}
