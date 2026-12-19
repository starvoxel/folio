// ------------------------------
// close-guard.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Holds the window's close and the app's quit while the page has unsaved work, and asks the page
 * instead, so it can save or prompt first (H1.6.3). The page's `quit` lets the close through.
 */

/** The page's say over closing: whether to hold, and the one-way pass that `quit` gives. */
export interface CloseGuard {
  /** The page has unsaved work (true) or none (false). */
  setActive(active: boolean): void;
  /** The page decided: closing goes ahead from now on. */
  allowClose(): void;
  /** True when a close or quit must wait for the page. */
  shouldHold(): boolean;
}

/**
 * Make a guard that holds nothing until the page says it has unsaved work.
 * @returns The guard.
 */
export function createCloseGuard(): CloseGuard {
  let active = false;
  let allowed = false;
  return {
    setActive: (value) => {
      active = value;
    },
    allowClose: () => {
      allowed = true;
    },
    shouldHold: () => active && !allowed,
  };
}

/** A cancellable close or quit event. */
export interface HoldableEvent {
  preventDefault(): void;
}

/** The parts of a window the guard uses, so tests can stand in for Electron's. */
export interface GuardedWindow {
  on(event: 'close', listener: (event: HoldableEvent) => void): void;
  readonly webContents: {
    on(event: 'render-process-gone' | 'did-start-loading', listener: () => void): void;
    send(channel: string): void;
  };
}

/**
 * Hold a close or quit when the guard says so, and tell the page through `channel`.
 * @param guard - The guard.
 * @param event - The close or quit event.
 * @param window - The window whose page decides, if there is one.
 * @param channel - The channel that tells the page.
 * @returns True when the event was held.
 */
export function holdForPage(
  guard: CloseGuard,
  event: HoldableEvent,
  window: GuardedWindow | undefined,
  channel: string,
): boolean {
  if (window === undefined || !guard.shouldHold()) {
    return false;
  }
  event.preventDefault();
  window.webContents.send(channel);
  return true;
}

/**
 * Guard a window: its close waits for the page while the page has unsaved work. A page that
 * crashes or loads again has no unsaved work any more, so the guard lets go.
 * @param window - The window.
 * @param guard - The guard.
 * @param channel - The channel that tells the page a close was held.
 */
export function guardWindow(window: GuardedWindow, guard: CloseGuard, channel: string): void {
  window.on('close', (event) => {
    holdForPage(guard, event, window, channel);
  });
  const release = (): void => {
    guard.setActive(false);
  };
  window.webContents.on('render-process-gone', release);
  window.webContents.on('did-start-loading', release);
}
