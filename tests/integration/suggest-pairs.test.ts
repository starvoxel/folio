// ------------------------------
// suggest-pairs.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { performance } from 'node:perf_hooks';

import { describe, expect, it } from 'vitest';

import { inventedTransaction } from '#tests/support/invented-transactions.js';
import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { createBudget } from '../../packages/core/src/budget/create-budget.js';
import { fixedClock } from '../../packages/core/src/domain/clock.js';
import { id } from '../../packages/core/src/domain/id.js';
import { localDate, type LocalDate } from '../../packages/core/src/domain/local-date.js';
import { money } from '../../packages/core/src/domain/money.js';
import {
  suggestPairs,
  undecidedLines,
} from '../../packages/core/src/modules/household/suggest-pairs.js';
import type { Transaction } from '../../packages/core/src/modules/household/transaction.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';

// Plan milestone 2's proposed bound for the search on a CI runner.
const SEARCH_BUDGET_MS = 1_000;
const EXISTING_ROWS = 30_000;
const NEW_ROWS = 500;
const ROWS_PER_DAY = 8;
const DISTINCT_AMOUNTS = 400;
const WINDOW_DAYS = 5;
const MS_PER_DAY = 86_400_000;
const FIRST_DAY = Date.UTC(2016, 0, 1);

const CHEQUING = id<'Account'>('00000000-0000-4000-8000-0000000000aa');
const SAVINGS = id<'Account'>('00000000-0000-4000-8000-0000000000bb');

/**
 * @param index - The row's position.
 * @returns A day, moving on every few rows.
 */
function dayOf(index: number): LocalDate {
  const day = new Date(FIRST_DAY + Math.floor(index / ROWS_PER_DAY) * MS_PER_DAY);
  return localDate(day.toISOString().slice(0, 10));
}

/**
 * @param index - The row's position, which decides its day, account, direction and amount.
 * @returns An invented transaction whose amount recurs, so most rows have candidates to weigh.
 */
function row(index: number): Transaction {
  const isOut = index % 2 === 0;
  const cents = ((Math.floor(index / 2) % DISTINCT_AMOUNTS) + 1) * 25;
  const amount = money(isOut ? -cents : cents);
  const base = inventedTransaction(index, isOut ? CHEQUING : SAVINGS, dayOf(index));
  return { ...base, amount, lines: base.lines.map((line) => ({ ...line, amount })) };
}

describe('suggestPairs', () => {
  describe('aNewImportAgainstTenYearsOfTransactions', () => {
    it('finishesWithinItsBudgetAndPairsEveryNewRow', () => {
      const model: BudgetModel = {
        ...createBudget('Household 2027', fixedClock(localDate('2027-01-01')), SHIPPED_REGISTRY),
        transactions: Array.from({ length: EXISTING_ROWS + NEW_ROWS }, (_, index) => row(index)),
      };
      const started = performance.now();
      const suggestions = suggestPairs({
        lines: undecidedLines(model, () => false),
        windowDays: WINDOW_DAYS,
        isDismissed: () => false,
      });
      const elapsedMs = performance.now() - started;
      expect(suggestions.filter((suggestion) => suggestion.isBest)).toHaveLength(
        (EXISTING_ROWS + NEW_ROWS) / 2,
      );
      expect(elapsedMs).toBeLessThan(SEARCH_BUDGET_MS);
    });
  });
});
