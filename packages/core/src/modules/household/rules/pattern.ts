// ------------------------------
// pattern.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The pattern engine of rule conditions (AD-9): one function in front of re2js, a linear-time RE2.
 * A person writes the patterns, so none ever runs on JavaScript's `RegExp`, which can hang.
 */

import { RE2JS, RE2JSException } from 're2js';

import { err, ok, type Result } from '../../../support/result.js';

/** The longest pattern a condition can hold, in UTF-16 code units. */
export const MAX_PATTERN_LENGTH = 200;

/** The most steps a compiled pattern can have; counted repeats such as `{1000}` multiply them. */
export const MAX_PATTERN_STEPS = 500;

/** The longest text a pattern runs on. With `MAX_PATTERN_STEPS` it bounds the work of one match. */
export const MAX_PATTERN_TEXT = 500;

/** Why a pattern cannot be used. */
export const PATTERN_FAILURE = {
  empty: 'empty',
  tooLong: 'tooLong',
  /** Not a regular expression RE2 accepts; it has no backreferences or lookarounds. */
  invalid: 'invalid',
  tooComplex: 'tooComplex',
} as const;

/** One of the values of `PATTERN_FAILURE`. */
export type PatternFailure = (typeof PATTERN_FAILURE)[keyof typeof PATTERN_FAILURE];

/** A pattern ready to run. */
export interface Pattern {
  /**
   * Look for the pattern anywhere in a text, ignoring case. Null when the text is over
   * `MAX_PATTERN_TEXT`, so the pattern did not run.
   */
  matches(text: string): boolean | null;
}

/**
 * Compile a pattern a person wrote.
 * @param source - The pattern.
 * @returns The pattern, or why it cannot be used; the failure never repeats its text.
 */
export function compilePattern(source: string): Result<Pattern, PatternFailure> {
  if (source === '') {
    return err(PATTERN_FAILURE.empty);
  }
  if (source.length > MAX_PATTERN_LENGTH) {
    return err(PATTERN_FAILURE.tooLong);
  }
  const compiled = compile(source);
  if (compiled === null) {
    return err(PATTERN_FAILURE.invalid);
  }
  if (compiled.programSize() > MAX_PATTERN_STEPS) {
    return err(PATTERN_FAILURE.tooComplex);
  }
  return ok({
    matches: (text) => (text.length > MAX_PATTERN_TEXT ? null : compiled.test(text)),
  });
}

/**
 * @param source - A pattern.
 * @returns It compiled, or null when RE2 refuses it.
 * @throws {Error} When the engine fails for another reason, which is a bug.
 */
function compile(source: string): RE2JS | null {
  try {
    return RE2JS.compile(source, RE2JS.CASE_INSENSITIVE);
  } catch (error) {
    if (error instanceof RE2JSException) {
      return null;
    }
    throw error;
  }
}
