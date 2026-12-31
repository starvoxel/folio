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

import { ACTION_KINDS, ActionButton, FILLED_BUTTON, type ActionKind } from './action-button.js';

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

/**
 * @param disabled - Whether the button is disabled.
 * @returns A rendered Add button that asks for attention.
 */
function renderAttention(disabled: boolean): HTMLElement {
  render(
    <ActionButton
      label="add"
      kind="add"
      emphasis="attention"
      onClick={() => undefined}
      testId="attention"
      disabled={disabled}
    />,
  );
  return screen.getByTestId('attention');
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

  describe('everyKindNotAskingForAttention', () => {
    it('hasNoAttentionLook', () => {
      const marked = ACTION_KINDS.filter(
        (kind) => renderKind(kind, kind).dataset['emphasis'] === 'attention',
      );
      expect(marked).toEqual([]);
    });
  });

  describe('anAddButtonAskingForAttention', () => {
    it('looksUnlikeAPlainAddAndIsNotFilled', () => {
      const plain = renderKind('add', 'plain');
      const marked = renderAttention(false);
      expect(marked.className).not.toBe(plain.className);
      expect(marked.matches(FILLED_BUTTON)).toBe(false);
    });

    it('keepsTheAddIcon', () => {
      const plain = renderKind('add', 'plain');
      const marked = renderAttention(false);
      expect(marked.querySelector('svg')?.innerHTML).toBe(plain.querySelector('svg')?.innerHTML);
    });
  });

  describe('aDisabledAddButtonAskingForAttention', () => {
    it('looksLikeAnyDisabledAdd', () => {
      render(
        <ActionButton label="add" kind="add" onClick={() => undefined} testId="plain" disabled />,
      );
      expect(renderAttention(true).className).toBe(screen.getByTestId('plain').className);
    });
  });

  describe('aButtonWithAChosenIcon', () => {
    it('showsThatIconBesideItsLabel', () => {
      render(<ActionButton label="Reset" icon="reset" onClick={() => undefined} testId="reset" />);
      expect(screen.getByTestId('reset').querySelector('svg')).not.toBeNull();
    });
  });
});
