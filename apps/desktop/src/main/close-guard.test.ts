// ------------------------------
// close-guard.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { createCloseGuard, guardWindow, holdForPage, type GuardedWindow } from './close-guard.js';

const CHANNEL = 'folio:close-requested';

/**
 * @returns A window that records what was sent to its page, and fires its events on demand.
 */
function fakeWindow() {
  const listeners = new Map<string, ((event: { preventDefault(): void }) => void)[]>();
  const sent: string[] = [];
  const add = (name: string, listener: (event: { preventDefault(): void }) => void): void => {
    listeners.set(name, [...(listeners.get(name) ?? []), listener]);
  };
  const window: GuardedWindow = {
    on: (name, listener) => {
      add(name, listener);
    },
    webContents: {
      on: (name, listener) => {
        add(name, listener);
      },
      send: (channel) => void sent.push(channel),
    },
  };
  const fire = (name: string): boolean => {
    let prevented = false;
    for (const listener of listeners.get(name) ?? []) {
      listener({
        preventDefault: () => {
          prevented = true;
        },
      });
    }
    return prevented;
  };
  return { window, sent, fire };
}

describe('guardWindow', () => {
  describe('aPageWithNoUnsavedWork', () => {
    it('letsTheWindowClose', () => {
      const { window, sent, fire } = fakeWindow();
      guardWindow(window, createCloseGuard(), CHANNEL);
      expect(fire('close')).toBe(false);
      expect(sent).toEqual([]);
    });
  });

  describe('aPageWithUnsavedWork', () => {
    it('holdsTheCloseAndAsksThePage', () => {
      const { window, sent, fire } = fakeWindow();
      const guard = createCloseGuard();
      guardWindow(window, guard, CHANNEL);
      guard.setActive(true);
      expect(fire('close')).toBe(true);
      expect(sent).toEqual([CHANNEL]);
    });
  });

  describe('afterThePageAllowedIt', () => {
    it('letsTheCloseThrough', () => {
      const { window, fire } = fakeWindow();
      const guard = createCloseGuard();
      guardWindow(window, guard, CHANNEL);
      guard.setActive(true);
      guard.allowClose();
      expect(fire('close')).toBe(false);
    });
  });

  describe('aPageThatCrashedOrReloaded', () => {
    it('noLongerHoldsTheClose', () => {
      for (const event of ['render-process-gone', 'did-start-loading']) {
        const { window, fire } = fakeWindow();
        const guard = createCloseGuard();
        guardWindow(window, guard, CHANNEL);
        guard.setActive(true);
        fire(event);
        expect(fire('close')).toBe(false);
      }
    });
  });
});

describe('holdForPage', () => {
  describe('noWindow', () => {
    it('holdsNothing', () => {
      const guard = createCloseGuard();
      guard.setActive(true);
      let prevented = false;
      const event = {
        preventDefault: () => {
          prevented = true;
        },
      };
      expect(holdForPage(guard, event, undefined, CHANNEL)).toBe(false);
      expect(prevented).toBe(false);
    });
  });
});
