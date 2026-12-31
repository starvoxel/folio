// ------------------------------
// virtual-table.test.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CellHint, RowMarks, VirtualTable } from './virtual-table.js';

const ROW_COUNT = 10_000;
const TABLE = 'rows';
const COLUMNS = [
  { key: 'date', title: 'Date' },
  { key: 'amount', title: 'Amount', align: 'end', share: 2 },
] as const;

beforeEach(() => {
  // jsdom lays nothing out; without heights no row would be in view.
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(34);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('VirtualTable', () => {
  describe('thousandsOfRows', () => {
    it('drawsOnlyThoseInViewAndTellsTheFullCount', () => {
      const rowAt = vi.fn((index: number) => ({ id: String(index), cells: { date: index } }));
      render(
        <VirtualTable
          label="Rows"
          columns={COLUMNS}
          rowCount={ROW_COUNT}
          rowAt={rowAt}
          testId={TABLE}
        />,
      );
      const built = new Set(rowAt.mock.calls.map(([index]) => index));
      expect(built.size).toBeGreaterThan(0);
      expect(built.size).toBeLessThan(100);
      expect(screen.getByRole('table').getAttribute('aria-rowcount')).toBe(String(ROW_COUNT + 1));
    });
  });

  describe('theKeyboard', () => {
    it('canFocusTheTableToScrollIt', () => {
      render(
        <VirtualTable
          label="Rows"
          columns={COLUMNS}
          rowCount={0}
          rowAt={() => ({ id: '', cells: {} })}
          testId={TABLE}
        />,
      );
      screen.getByTestId(TABLE).focus();
      expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Rows' }));
    });
  });
});

describe('CellHint', () => {
  describe('theTextOfACell', () => {
    it('takesFocusAndIsDescribedByTheTooltip', async () => {
      render(<CellHint text="Travel" tooltip="Rule: fuel" />);
      const hint = screen.getByText('Travel');
      expect(hint.tabIndex).toBe(0);
      fireEvent.pointerEnter(hint);
      const tooltip = await screen.findByRole('tooltip');
      expect(tooltip.textContent).toBe('Rule: fuel');
      expect(hint.getAttribute('aria-describedby')).toBe(tooltip.id);
    });
  });
});

describe('RowMarks', () => {
  describe('aMarkWithAReason', () => {
    it('showsBothAsText', () => {
      render(<RowMarks marks={[{ label: 'Check this', tone: 'warning', detail: 'Unusual' }]} />);
      expect(screen.getByText('Check this')).toBeDefined();
      expect(screen.getByText('Unusual')).toBeDefined();
    });
  });

  describe('aMarkWithATooltip', () => {
    it('takesFocusAndIsDescribedByIt', async () => {
      render(<RowMarks marks={[{ label: 'Replaces', tone: 'plain', tooltip: 'The old one' }]} />);
      const mark = screen.getByRole('note');
      expect(mark.tabIndex).toBe(0);
      // Fluent shows it on focus only after a key press, which the end-to-end test covers.
      fireEvent.pointerEnter(mark);
      const tooltip = await screen.findByRole('tooltip');
      expect(tooltip.textContent).toBe('The old one');
      expect(mark.getAttribute('aria-describedby')).toBe(tooltip.id);
    });
  });
});
