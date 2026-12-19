// ------------------------------
// action-button.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ActionButton, type ActionKind } from './action-button.js';

afterEach(cleanup);

/**
 * @param kind - The button's job.
 * @param testId - Its test id.
 * @returns The rendered button.
 */
function renderKind(kind: ActionKind, testId: string): HTMLElement {
  render(<ActionButton label={kind} kind={kind} onClick={() => undefined} testId={testId} />);
  return screen.getByTestId(testId);
}

describe('ActionButton', () => {
  describe('twoButtonsOfOneKind', () => {
    it('lookTheSame', () => {
      const first = renderKind('add', 'first');
      const second = renderKind('add', 'second');
      expect(first.className).toBe(second.className);
    });
  });

  describe('buttonsOfDifferentKinds', () => {
    it('lookDifferent', () => {
      const add = renderKind('add', 'add');
      const cancel = renderKind('cancel', 'cancel');
      expect(add.className).not.toBe(cancel.className);
    });
  });

  describe('anAddButton', () => {
    it('showsAnIconBesideItsLabel', () => {
      const add = renderKind('add', 'add');
      expect([add.querySelector('svg') !== null, add.textContent]).toEqual([true, 'add']);
    });
  });
});
