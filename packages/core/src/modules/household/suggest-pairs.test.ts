// ------------------------------
// suggest-pairs.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { CLASSIFIED_HOUSEHOLD, householdTransaction } from '#tests/support/classified-household.js';
import { id } from '../../domain/id.js';
import { localDate } from '../../domain/local-date.js';
import { money } from '../../domain/money.js';
import {
  suggestPairs,
  undecidedLines,
  type PairableLine,
  type PairSuggestion,
} from './suggest-pairs.js';

const WINDOW_DAYS = 5;

/** A line a test can name in its expectations. */
interface NamedLine extends PairableLine {
  readonly name: string;
}

/**
 * @param name - What the test calls the line.
 * @param account - Its account, by number.
 * @param day - Its day in November 2026.
 * @param cents - Its amount.
 * @returns The line.
 */
function line(name: string, account: number, day: number, cents: number): NamedLine {
  return {
    name,
    accountId: id<'Account'>(`ac000000-0000-4000-8000-${String(account).padStart(12, '0')}`),
    date: localDate(`2026-11-${String(day).padStart(2, '0')}`),
    amount: money(cents),
  };
}

/**
 * @param lines - The lines, earliest imported first.
 * @param dismissed - Pairs the household dismissed, as `from>to`.
 * @returns The suggestions.
 */
function suggest(
  lines: readonly NamedLine[],
  dismissed: readonly string[] = [],
): readonly PairSuggestion<NamedLine>[] {
  return suggestPairs({
    lines,
    windowDays: WINDOW_DAYS,
    isDismissed: (from, to) => dismissed.includes(`${from.name}>${to.name}`),
  });
}

/**
 * @param suggestions - Suggestions.
 * @returns Each as `from>to`, an alternative in brackets.
 */
function named(suggestions: readonly PairSuggestion<NamedLine>[]): readonly string[] {
  return suggestions.map(({ from, to, isBest }) =>
    isBest ? `${from.name}>${to.name}` : `(${from.name}>${to.name})`,
  );
}

describe('suggestPairs', () => {
  describe('equalAndOppositeAmountsOnTwoAccounts', () => {
    it('pairWithinTheWindowInEitherDateOrder', () => {
      expect(named(suggest([line('out', 1, 10, -500), line('in', 2, 15, 500)]))).toEqual([
        'out>in',
      ]);
      expect(named(suggest([line('out', 1, 15, -500), line('in', 2, 10, 500)]))).toEqual([
        'out>in',
      ]);
    });

    it('doNotPairOneDayPastTheWindow', () => {
      expect(suggest([line('out', 1, 10, -500), line('in', 2, 16, 500)])).toEqual([]);
      expect(suggest([line('out', 1, 16, -500), line('in', 2, 10, 500)])).toEqual([]);
    });
  });

  describe('linesThatAreNoTransfer', () => {
    it('stayUnpaired', () => {
      expect(suggest([line('out', 1, 10, -500)])).toEqual([]);
      expect(suggest([line('out', 1, 10, -500), line('in', 1, 10, 500)])).toEqual([]);
      expect(suggest([line('out', 1, 10, -500), line('in', 2, 10, 501)])).toEqual([]);
      expect(suggest([line('out', 1, 10, -500), line('out2', 2, 10, -500)])).toEqual([]);
      expect(suggest([line('zero', 1, 10, 0), line('zero2', 2, 10, 0)])).toEqual([]);
    });
  });

  describe('twoCandidates', () => {
    it('givesTheClosestDateAndKeepsTheOtherAsAnAlternative', () => {
      const lines = [line('far', 2, 13, 500), line('out', 1, 10, -500), line('near', 3, 9, 500)];
      expect(named(suggest(lines))).toEqual(['out>near', '(out>far)']);
    });

    it('givesATieToTheEarlierImportedLine', () => {
      const [first, second] = [line('first', 2, 12, 500), line('second', 3, 8, 500)];
      const out = line('out', 1, 10, -500);
      expect(named(suggest([out, first, second]))).toEqual(['out>first', '(out>second)']);
      expect(named(suggest([second, out, first]))).toEqual(['out>second', '(out>first)']);
    });

    it('letsTheLoserPairWithAnotherLine', () => {
      const lines = [
        line('out', 1, 10, -500),
        line('near', 2, 10, 500),
        line('far', 2, 13, 500),
        line('lateOut', 1, 14, -500),
      ];
      expect(named(suggest(lines))).toEqual([
        'out>near',
        'lateOut>far',
        '(out>far)',
        '(lateOut>near)',
      ]);
    });
  });

  describe('aDismissedPair', () => {
    it('isNotSuggestedAgainAndTheNextClosestIs', () => {
      const lines = [line('out', 1, 10, -500), line('near', 2, 10, 500), line('far', 3, 13, 500)];
      expect(named(suggest(lines, ['out>near']))).toEqual(['out>far']);
    });
  });

  describe('anyLines', () => {
    const anyLines = fc
      .array(
        fc.record({
          account: fc.integer({ min: 1, max: 3 }),
          day: fc.integer({ min: 1, max: 30 }),
          cents: fc.constantFrom(-200, -100, 100, 200),
        }),
        { maxLength: 25 },
      )
      .map((rows) => rows.map((row, at) => line(String(at), row.account, row.day, row.cents)));

    it('areEachInAtMostOneBestSuggestion', () => {
      fc.assert(
        fc.property(anyLines, (lines) => {
          const best = suggest(lines).filter((suggestion) => suggestion.isBest);
          const used = best.flatMap(({ from, to }) => [from.name, to.name]);
          expect(new Set(used).size).toBe(used.length);
        }),
      );
    });

    it('giveExactlyThePairsASimpleSearchFinds', () => {
      fc.assert(
        fc.property(anyLines, (lines) => {
          const dayOf = (row: NamedLine): number => Number(row.date.slice(-2));
          const expected = lines.flatMap((from) =>
            lines
              .filter(
                (to) =>
                  from.amount < 0 &&
                  to.amount + from.amount === 0 &&
                  to.accountId !== from.accountId &&
                  Math.abs(dayOf(to) - dayOf(from)) <= WINDOW_DAYS,
              )
              .map((to) => `${from.name}>${to.name}`),
          );
          const found = suggest(lines).map(({ from, to }) => `${from.name}>${to.name}`);
          expect([...found].sort()).toEqual([...expected].sort());
        }),
      );
    });
  });
});

describe('undecidedLines', () => {
  describe('aHouseholdWithFraudSplitsAndDecisions', () => {
    const split = householdTransaction('split');
    const lines = undecidedLines(
      CLASSIFIED_HOUSEHOLD,
      (ref) => ref.transactionId === split.id && ref.line === 0,
    );

    it('leavesOutConfirmedFraud', () => {
      const fraud = householdTransaction('fraudOnCard').id;
      expect(lines.some((row) => row.ref.transactionId === fraud)).toBe(false);
    });

    it('leavesOutOnlyTheDecidedPartOfASplit', () => {
      const parts = lines.filter((row) => row.ref.transactionId === split.id);
      expect(parts.map((row) => row.ref.line)).toEqual([1]);
    });

    it('findsTheTransfersOfTheHousehold', () => {
      const best = suggestPairs({ lines, windowDays: 5, isDismissed: () => false });
      const cardPayment = best.find(
        (pair) => pair.from.ref.transactionId === householdTransaction('cardPaymentOut').id,
      );
      expect(cardPayment?.to.ref.transactionId).toBe(householdTransaction('cardPaymentIn').id);
    });
  });
});
