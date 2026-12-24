// ------------------------------
// pattern.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import {
  compilePattern,
  MAX_PATTERN_LENGTH,
  MAX_PATTERN_TEXT,
  PATTERN_FAILURE,
  type Pattern,
} from './pattern.js';

/**
 * @param source - A pattern that compiles.
 * @returns It compiled.
 */
function compiled(source: string): Pattern {
  const pattern = compilePattern(source);
  if (!pattern.ok) {
    throw new Error(`Refused: ${pattern.error}`);
  }
  return pattern.value;
}

describe('compilePattern', () => {
  describe('aUsablePattern', () => {
    it('isFoundAnywhereInTheText', () => {
      expect(compiled('lane\\s+grocer').matches('maple lane  grocer #0142')).toBe(true);
      expect(compiled('^lane').matches('maple lane grocer')).toBe(false);
    });

    it('ignoresCaseAccentedLettersIncluded', () => {
      expect(compiled('café').matches('CAFÉ DU COIN')).toBe(true);
    });

    it('canRunAgainWithTheSameAnswer', () => {
      const pattern = compiled('grocer');
      expect([pattern.matches('grocer'), pattern.matches('grocer')]).toEqual([true, true]);
    });
  });

  describe('aPatternThatWouldHangABacktrackingEngine', () => {
    // On JavaScript's RegExp this never finishes, so the test's own time limit would fail it.
    it('answersOnTheLongestTextAllowed', () => {
      const text = `${'a'.repeat(MAX_PATTERN_TEXT - 1)}!`;
      expect(compiled('(a+)+$').matches(text)).toBe(false);
      expect(compiled('(a|aa|a?)*b').matches(text)).toBe(false);
    });
  });

  describe('aTextOverTheLimit', () => {
    it('isNotSearched', () => {
      const pattern = compiled('a');
      expect(pattern.matches('a'.repeat(MAX_PATTERN_TEXT))).toBe(true);
      expect(pattern.matches('a'.repeat(MAX_PATTERN_TEXT + 1))).toBeNull();
    });
  });

  describe('aPatternThatCannotBeUsed', () => {
    it.each([
      ['', PATTERN_FAILURE.empty],
      ['a'.repeat(MAX_PATTERN_LENGTH + 1), PATTERN_FAILURE.tooLong],
      ['[', PATTERN_FAILURE.invalid],
      ['(a)\\1', PATTERN_FAILURE.invalid],
      ['(?=a)', PATTERN_FAILURE.invalid],
      ['(a{100}){100}', PATTERN_FAILURE.invalid],
      ['(a?){900}', PATTERN_FAILURE.tooComplex],
    ])('isRefusedWithACode', (source, failure) => {
      expect(compilePattern(source)).toEqual({ ok: false, error: failure });
    });
  });

  describe('aPatternAtTheLengthLimit', () => {
    it('compiles', () => {
      expect(compilePattern('a'.repeat(MAX_PATTERN_LENGTH)).ok).toBe(true);
    });
  });
});
