// ------------------------------
// rule.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * A categorization rule (C1.3, C1.4): what a transaction must look like and the category it then
 * gets. A rule is shared by every account or belongs to one provider profile (C1.5).
 */

import type { Id } from '../../../domain/id.js';
import type { Money } from '../../../domain/money.js';

/** What a condition looks at. */
export const CONDITION_KIND = {
  description: 'description',
  amount: 'amount',
  account: 'account',
  /** A column of the provider's file, such as a merchant category code. */
  field: 'field',
} as const;

/**
 * How a description condition compares its text. Case never matters; extra spaces matter only to a
 * pattern, which reads the description as the bank wrote it.
 */
export const TEXT_MATCH = {
  contains: 'contains',
  startsWith: 'startsWith',
  exact: 'exact',
  /** A regular expression, found anywhere in the description. */
  pattern: 'pattern',
} as const;

/** One of the values of `TEXT_MATCH`. */
export type TextMatch = (typeof TEXT_MATCH)[keyof typeof TEXT_MATCH];

/** One thing a transaction must fit. */
export type RuleCondition =
  | {
      readonly kind: typeof CONDITION_KIND.description;
      readonly match: TextMatch;
      readonly text: string;
    }
  | {
      /** Money out is negative, as on the transaction. Both ends count; an exact amount is both. */
      readonly kind: typeof CONDITION_KIND.amount;
      /** Null for no lower end; `max` is then set. */
      readonly min: Money | null;
      readonly max: Money | null;
    }
  | { readonly kind: typeof CONDITION_KIND.account; readonly accountId: Id<'Account'> }
  | {
      readonly kind: typeof CONDITION_KIND.field;
      readonly column: string;
      readonly value: string;
    };

/** One of the values of `CONDITION_KIND`. */
export type ConditionKind = RuleCondition['kind'];

/** A condition of one kind. */
export type ConditionOf<K extends ConditionKind> = Extract<RuleCondition, { readonly kind: K }>;

/** A rule. It applies to a transaction that fits all its conditions. */
export interface Rule {
  readonly id: Id<'Rule'>;
  /** The provider profile whose accounts it applies to, or null for every account (C1.5). */
  readonly profileId: string | null;
  /** At least one, all different, since their number decides which rule wins (C1.7). */
  readonly conditions: readonly RuleCondition[];
  readonly categoryId: Id<'Category'>;
  /** Decides only between rules that tie otherwise; the lower number wins (C1.7). */
  readonly priority: number;
  readonly isDisabled: boolean;
}
