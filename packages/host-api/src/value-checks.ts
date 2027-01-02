// ------------------------------
// value-checks.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Checks of values that cross the bridge, and the type a table of event checks has. */

/** An object whose fields are not checked yet. */
export type Unknown = Readonly<Record<string, unknown>>;

/**
 * @param value - Untrusted input.
 * @returns True for an object that is not a list.
 */
export function isRecord(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param value - Untrusted input.
 * @returns True for a whole number from zero.
 */
export function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * @param known - A constant object whose values are the allowed strings.
 * @param value - Untrusted input.
 * @returns The matching value of the constant, or undefined when there is none.
 */
export function knownValue<T extends string>(
  known: Readonly<Record<string, T>>,
  value: unknown,
): T | undefined {
  return Object.values(known).find((candidate) => candidate === value);
}

/** The shapes of names an event may carry, which the core defines and its host passes in. */
export interface NameChecks {
  readonly isId: (value: unknown) => value is string;
  readonly isModuleName: (value: unknown) => value is string;
  readonly isCommandKind: (value: unknown) => value is string;
  /** The most modules a file can list. */
  readonly maxModules: number;
}

/** The check of each kind of event: the event with only its known fields, or null. */
export type EventParsers<E extends { readonly kind: string }> = {
  readonly [K in E['kind']]: (
    fields: Unknown,
    names: NameChecks,
  ) => Extract<E, { readonly kind: K }> | null;
};
