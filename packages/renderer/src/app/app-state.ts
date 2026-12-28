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
  DEFAULT_MACHINE_SETTINGS,
  type Clock,
  type Id,
  type MachineSettings,
  type Store,
  type ThemePreference,
  type YearMonth,
} from '@folio/core';
import type { FileRef } from '@folio/host-api';

import type { SaveTimingSettings } from '../session/save-coordinator.js';
import { minutesToMs } from '../session/save-timing.js';
import { SETUP_CLOSED, SETUP_FLOW_KIND, type SetupFlow } from '../setup/setup-flow.js';
import type { PageId } from './pages.js';

/** The UI state of the app shell. It holds no financial data. */
export interface AppState {
  readonly page: PageId;
  readonly themePreference: ThemePreference;
  /** The open budget file's name; null while none is open. */
  readonly fileName: string | null;
  /** The save timing from the machine settings (H1.6, H1.6.4). */
  readonly saveTiming: SaveTimingMinutes;
  /** A close the person or the host asked for, waiting for the close prompt; null for none. */
  readonly closeRequest: CloseTarget | null;
  /** The month the month picker shows. */
  readonly month: YearMonth;
  /** False until the machine settings have been read. */
  readonly ready: boolean;
  /** Where the dialog that sets up a new budget is: closed, being filled in, or making the file. */
  readonly setup: SetupFlow;
  /**
   * What the import dialog was opened with; null while it is closed. What it shows is household
   * data, so it is not kept here.
   */
  readonly importRequest: ImportRequest | null;
}

/** What the import dialog opens with. */
export interface ImportRequest {
  /** Files chosen already, such as dropped ones; none asks the person to choose. */
  readonly files: readonly FileRef[];
  /** The account to start with (S1.21); null suggests one from the file's provider. */
  readonly accountId: Id<'Account'> | null;
}

/** Opens the import dialog with nothing chosen. */
const EMPTY_IMPORT: ImportRequest = { files: [], accountId: null };

/** The save timing settings, in whole minutes. */
export type SaveTimingMinutes = Pick<MachineSettings, 'autosaveMinutes' | 'saveGapMinutes'>;

/**
 * Turn the save timing settings into what the save coordinator reads.
 * @param minutes - The settings, in whole minutes.
 * @returns The autosave interval and the minimum gap, in milliseconds.
 */
export function saveTimingMs(minutes: SaveTimingMinutes): SaveTimingSettings {
  return {
    autosaveMs: minutesToMs(minutes.autosaveMinutes),
    minGapMs: minutesToMs(minutes.saveGapMinutes),
  };
}

/** What a close request closes: the app (the window or quit), or only the open file. */
export const CLOSE_TARGET = { app: 'app', file: 'file' } as const;

/** What a close request closes. */
export type CloseTarget = (typeof CLOSE_TARGET)[keyof typeof CLOSE_TARGET];

/** One change of the UI state. */
export type StateMove = (state: AppState) => AppState;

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
    fileName: null,
    saveTiming: {
      autosaveMinutes: DEFAULT_MACHINE_SETTINGS.autosaveMinutes,
      saveGapMinutes: DEFAULT_MACHINE_SETTINGS.saveGapMinutes,
    },
    closeRequest: null,
    month: currentMonth(clock),
    ready: false,
    setup: SETUP_CLOSED,
    importRequest: null,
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
  const { autosaveMinutes, saveGapMinutes } = settings;
  return {
    ...state,
    themePreference: settings.theme,
    saveTiming: { autosaveMinutes, saveGapMinutes },
    ready: true,
  };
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
 * Open the import dialog over the open budget.
 * @param state - The current state.
 * @param importRequest - The files and account to start with; nothing chosen when omitted.
 * @returns The new state; the same object when no budget is open or another dialog is.
 */
export function openImport(state: AppState, importRequest: ImportRequest = EMPTY_IMPORT): AppState {
  return state.fileName === null || isDialogOpen(state) ? state : { ...state, importRequest };
}

/**
 * Close the import dialog.
 * @param state - The current state.
 * @returns The new state; the same object when it is closed already.
 */
export function closeImport(state: AppState): AppState {
  return state.importRequest === null ? state : { ...state, importRequest: null };
}

/**
 * Tell whether a dialog that fills in work is open, over which a menu must not open another.
 * @param state - The current state.
 * @returns True while the setup or import dialog is open.
 */
export function isDialogOpen(state: AppState): boolean {
  return state.importRequest !== null || state.setup.kind !== SETUP_FLOW_KIND.closed;
}

/**
 * Show a budget file as the open one: its name in the top bar.
 * @param state - The current state.
 * @param fileName - The file's name.
 * @returns The new state.
 */
export function showOpenFile(state: AppState, fileName: string): AppState {
  return { ...state, fileName };
}

/**
 * Show that no budget file is open, after one was closed; an import into it ends.
 * @param state - The current state.
 * @returns The new state, with no file name.
 */
export function showNoFile(state: AppState): AppState {
  return { ...state, fileName: null, importRequest: null };
}

/**
 * Ask for a close, which the close prompt carries out. A request already waiting is kept, so a
 * second click does not turn closing the app into closing the file.
 * @param state - The current state.
 * @param target - What to close.
 * @returns The new state; the same object when a request is already waiting.
 */
export function requestClose(state: AppState, target: CloseTarget): AppState {
  return state.closeRequest === null ? { ...state, closeRequest: target } : state;
}

/**
 * Forget the close request, once the close prompt has taken it.
 * @param state - The current state.
 * @returns The new state; the same object when none was waiting.
 */
export function clearCloseRequest(state: AppState): AppState {
  return state.closeRequest === null ? state : { ...state, closeRequest: null };
}
