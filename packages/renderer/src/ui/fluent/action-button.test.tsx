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

import { ACTION_KINDS, ActionButton, type ActionKind } from './action-button.js';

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
  describe('everyKind', () => {
    it('showsAnIconBesideItsLabel', () => {
      const missing = ACTION_KINDS.filter((kind) => {
        const button = renderKind(kind, kind);
        return button.querySelector('svg') === null || button.textContent !== kind;
      });
      expect(missing).toEqual([]);
    });
  });

  describe('aNextButton', () => {
    it('putsItsIconAfterItsLabel', () => {
      const next = renderKind('next', 'next');
      expect(next.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    });
  });

  describe('aBackButton', () => {
    it('putsItsIconBeforeItsLabel', () => {
      const back = renderKind('back', 'back');
      expect(back.firstChild?.nodeType).toBe(Node.ELEMENT_NODE);
    });
  });

  describe('aButtonWithAChosenIcon', () => {
    it('showsThatIconBesideItsLabel', () => {
      render(<ActionButton label="Reset" icon="reset" onClick={() => undefined} testId="reset" />);
      expect(screen.getByTestId('reset').querySelector('svg')).not.toBeNull();
    });
  });
});
