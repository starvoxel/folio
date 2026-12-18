// ------------------------------
// app-state.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Where the shell's UI state lives and changes: current page, month, theme choice and file status.
 * Financial data stays in the budget document.
 */

import {
  createStore,
  currentMonth,
  type Clock,
  type MachineSettings,
  type Store,
  type ThemePreference,
  type YearMonth,
} from '@folio/core';

import { SETUP_CLOSED, type SetupFlow } from '../setup/setup-flow.js';
import type { PageId } from './pages.js';

/** The UI state of the app shell. It holds no financial data. */
export interface AppState {
  readonly page: PageId;
  readonly themePreference: ThemePreference;
  /** Placeholder until files can be opened: the name the top bar shows. */
  readonly fileName: string;
  readonly hasUnsavedChanges: boolean;
  /** The month the month picker shows. */
  readonly month: YearMonth;
  /** False until the machine settings have been read. */
  readonly ready: boolean;
  /** Where the dialog that sets up a new budget is: closed, being filled in, or making the file. */
  readonly setup: SetupFlow;
}

/** The store that holds `AppState`. */
export type AppStore = Store<AppState>;

/**
 * Make the state the app starts in.
 * @param clock - Tells which month is current.
 * @returns The initial state.
 */
export function initialAppState(clock: Clock): AppState {
  return {
    page: 'overview',
    themePreference: 'system',
    fileName: 'Household 2026.folio',
    hasUnsavedChanges: false,
    month: currentMonth(clock),
    ready: false,
    setup: SETUP_CLOSED,
  };
}

/**
 * Make a store holding the starting state.
 * @param clock - Tells which month is current.
 * @returns The store.
 */
export function createAppStore(clock: Clock): AppStore {
  return createStore(initialAppState(clock));
}

/**
 * Show another page.
 * @param state - The current state.
 * @param page - The page to show.
 * @returns The new state; the same object when the page is already showing.
 */
export function navigateTo(state: AppState, page: PageId): AppState {
  return state.page === page ? state : { ...state, page };
}

/**
 * Change the theme choice.
 * @param state - The current state.
 * @param themePreference - The new choice.
 * @returns The new state; the same object when nothing changes.
 */
export function chooseTheme(state: AppState, themePreference: ThemePreference): AppState {
  return state.themePreference === themePreference ? state : { ...state, themePreference };
}

/**
 * Change the month the picker shows.
 * @param state - The current state.
 * @param month - The chosen month.
 * @returns The new state; the same object when nothing changes.
 */
export function chooseMonth(state: AppState, month: YearMonth): AppState {
  return state.month === month ? state : { ...state, month };
}

/**
 * Apply the machine settings once they have been read.
 * @param state - The current state.
 * @param settings - The settings read from the host.
 * @returns The new state, marked ready.
 */
export function applySettings(state: AppState, settings: MachineSettings): AppState {
  return { ...state, themePreference: settings.theme, ready: true };
}

/**
 * Move the setup dialog to its next state.
 * @param state - The current state.
 * @param move - One of the moves of `setup-flow`, such as `openSetup`.
 * @returns The new state; the same object when the move changes nothing.
 */
export function updateSetup(state: AppState, move: (flow: SetupFlow) => SetupFlow): AppState {
  const setup = move(state.setup);
  return setup === state.setup ? state : { ...state, setup };
}

/**
 * Show a budget file as the open one: its name in the top bar, with nothing unsaved.
 * @param state - The current state.
 * @param fileName - The file's name.
 * @returns The new state.
 */
export function showOpenFile(state: AppState, fileName: string): AppState {
  return { ...state, fileName, hasUnsavedChanges: false };
}
