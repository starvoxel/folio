// ------------------------------
// line-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  CATEGORIZED_BUDGET,
  CATEGORY,
  NOVEMBER,
  SHOP,
  lineOf,
  linesOf,
  transactionId,
} from '#tests/support/categorized-budget.js';
import { inventedCategoryId } from '#tests/support/invented-rules.js';
import { contextWith, refusal, run } from '#tests/support/run-command.js';
import type { Command } from '../../commands/command.js';
import { FAILURE } from '../../commands/failure.js';
import { id } from '../../domain/id.js';
import { money } from '../../domain/money.js';
import { CATEGORY_COMMAND, CATEGORY_FAILURE } from './category-commands.js';
import { LINE_COMMAND, LINE_FAILURE, type SplitLine } from './line-commands.js';
import { TRANSACTION_FAILURE } from './transaction-commands.js';
import { CATEGORY_SET_BY, lineByHand } from './transaction.js';
import { TRANSFER_COMMAND, TRANSFER_FAILURE } from './transfer-commands.js';

/**
 * @param lines - The cents and category of each share.
 * @returns The command that splits the December grocer.
 */
function split(...lines: readonly (readonly [number, SplitLine['categoryId']])[]): Command {
  return {
    kind: LINE_COMMAND.splitTransaction,
    id: transactionId(SHOP.grocerDecember),
    lines: lines.map(([cents, categoryId]) => ({ amount: money(cents), categoryId })),
  };
}

/**
 * @param text - What to write.
 * @returns The command that notes it on the December grocer.
 */
function note(text: string): Command {
  return {
    kind: LINE_COMMAND.setTransactionNote,
    id: transactionId(SHOP.grocerDecember),
    note: text,
  };
}

const { groceries, dining, travel } = CATEGORY;
const splitInTwo = run(CATEGORIZED_BUDGET, split([-6_000, groceries], [-4_000, null]));

describe('setLineCategory', () => {
  const choose = (line: number, categoryId = dining): Command => ({
    kind: LINE_COMMAND.setLineCategory,
    line: lineOf(SHOP.grocerDecember, line),
    categoryId,
  });

  describe('oneLineOfASplit', () => {
    it('isSetByHandAndTheOtherKept', () => {
      expect(linesOf(run(splitInTwo, choose(1)), SHOP.grocerDecember)).toEqual([
        lineByHand(money(-6_000), groceries),
        lineByHand(money(-4_000), dining),
      ]);
    });
  });

  describe('aLineOrCategoryThatIsNotThere', () => {
    it('isRefused', () => {
      const archived = run(CATEGORIZED_BUDGET, {
        kind: CATEGORY_COMMAND.archiveCategory,
        id: travel,
        moveTo: null,
      });
      expect(refusal(archived, choose(1)).code).toBe(TRANSFER_FAILURE.unknownLine);
      expect(refusal(archived, choose(0, travel)).code).toBe(CATEGORY_FAILURE.categoryArchived);
      expect(refusal(archived, choose(0, inventedCategoryId(99))).code).toBe(
        CATEGORY_FAILURE.unknownCategory,
      );
    });
  });

  describe('aLockedMonth', () => {
    it('isRefused', () => {
      const command: Command = {
        kind: LINE_COMMAND.setLineCategory,
        line: lineOf(SHOP.grocerNovember),
        categoryId: dining,
      };
      expect(refusal(CATEGORIZED_BUDGET, command, contextWith([NOVEMBER]))).toEqual({
        code: FAILURE.monthLocked,
        months: [NOVEMBER],
      });
    });
  });
});

describe('splitTransaction', () => {
  describe('sharesThatAddUp', () => {
    it('becomeTheLinesAndAnOpenShareStaysUncategorized', () => {
      const lines = linesOf(splitInTwo, SHOP.grocerDecember);
      expect(lines.map((line) => line.setBy)).toEqual([
        CATEGORY_SET_BY.manual,
        CATEGORY_SET_BY.none,
      ]);
    });

    it('canGoBackToOneLine', () => {
      const joined = run(splitInTwo, split([-10_000, groceries]));
      expect(linesOf(joined, SHOP.grocerDecember)).toEqual([lineByHand(money(-10_000), groceries)]);
    });
  });

  describe('sharesThatCannotBeASplit', () => {
    it('areRefusedWithTheReason', () => {
      const why = (command: Command): string => refusal(CATEGORIZED_BUDGET, command).code;
      expect(why(split([-6_000, groceries], [-3_999, dining]))).toBe(LINE_FAILURE.splitNotExact);
      expect(why(split())).toBe(LINE_FAILURE.splitNotExact);
      expect(why(split([Number.MAX_SAFE_INTEGER, groceries], [2, dining]))).toBe(
        LINE_FAILURE.splitNotExact,
      );
      const max = Number.MAX_SAFE_INTEGER;
      expect(why(split([max, null], [1, null], [-max, null], [-10_001, null]))).toBe(
        LINE_FAILURE.splitNotExact,
      );
      expect(why(split([-10_000, groceries], [0, dining]))).toBe(LINE_FAILURE.splitLineEmpty);
      expect(why(split([-10_000, inventedCategoryId(99)]))).toBe(CATEGORY_FAILURE.unknownCategory);
    });
  });

  describe('aLineInATransfer', () => {
    const marked = run(splitInTwo, {
      kind: TRANSFER_COMMAND.markTransferOut,
      id: id<'TransferDecision'>('dd000000-0000-4000-8000-000000000001'),
      from: lineOf(SHOP.grocerDecember, 1),
      destination: { kind: 'savings' },
    });

    it('hasToKeepItsPlaceAndAmount', () => {
      const code = LINE_FAILURE.splitChangesTransfer;
      expect(refusal(marked, split([-10_000, groceries]))).toEqual({ code });
      expect(refusal(marked, split([-4_000, null], [-6_000, groceries]))).toEqual({ code });
    });

    it('letsTheOtherLinesBeSplitFurther', () => {
      const model = run(marked, split([-5_000, groceries], [-4_000, null], [-1_000, dining]));
      expect(linesOf(model, SHOP.grocerDecember)).toHaveLength(3);
    });
  });
});

describe('setTransactionNote', () => {
  describe('someText', () => {
    it('isKeptTrimmedAndRemovedWhenEmptied', () => {
      const noted = run(CATEGORIZED_BUDGET, note('  for the party '));
      expect(noted.transactions[SHOP.grocerDecember]?.note).toBe('for the party');
      expect(run(noted, note(' ')).transactions).toEqual(CATEGORIZED_BUDGET.transactions);
    });
  });

  describe('aTransactionThatIsGone', () => {
    it('isRefused', () => {
      expect(refusal({ ...CATEGORIZED_BUDGET, transactions: [] }, note('x'))).toEqual({
        code: TRANSACTION_FAILURE.unknownTransaction,
      });
    });
  });
});
