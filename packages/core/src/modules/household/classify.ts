// ------------------------------
// classify.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The classifier (AD-3): the one place that decides whether a transaction line is income, spending,
 * savings, a neutral transfer or excluded. Every total comes from it.
 */

import type { BudgetModel } from '../../budget/model.js';
import type { Id } from '../../domain/id.js';
import { yearMonthOf, type YearMonth } from '../../domain/local-date.js';
import type { Money } from '../../domain/money.js';
import { INCOME_CATEGORY_ID } from './category.js';
import {
  TRANSFER_TREATMENT,
  type HouseholdAccount,
  type TransferTreatment,
} from './household-account.js';
import type { LineRef, Transaction, TransactionLine } from './transaction.js';

/** The ways a line can count. */
export const TREATMENT = {
  income: 'income',
  spending: 'spending',
  savings: 'savings',
  neutralTransfer: 'neutralTransfer',
  excluded: 'excluded',
} as const;

/** Why a line is left out of every total. */
export const EXCLUDED_REASON = { fraud: 'fraud', account: 'account' } as const;

/** One of the values of `EXCLUDED_REASON`. */
export type ExcludedReason = (typeof EXCLUDED_REASON)[keyof typeof EXCLUDED_REASON];

/** How one line counts. A refund is spending with money in, so it lowers its category. */
export type Treatment =
  | {
      readonly kind:
        typeof TREATMENT.income | typeof TREATMENT.savings | typeof TREATMENT.neutralTransfer;
    }
  | {
      readonly kind: typeof TREATMENT.spending;
      /** Null while the line is uncategorized. */
      readonly categoryId: Id<'Category'> | null;
    }
  | { readonly kind: typeof TREATMENT.excluded; readonly reason: ExcludedReason };

/** What money leaving the included accounts can count as (T1.5, T1.13). */
export type CountsAs = Exclude<TransferTreatment, typeof TRANSFER_TREATMENT.notApplicable>;

/** The kinds of answer transfer pairing gives about a line. */
export const TRANSFER_ANSWER = {
  paired: 'paired',
  toInvestment: 'toInvestment',
  markedOut: 'markedOut',
} as const;

/** What transfer pairing says about a line: where its money went, or how it was marked. */
export type TransferAnswer =
  | {
      readonly kind: typeof TRANSFER_ANSWER.paired;
      /** The account of the pair's other line. */
      readonly otherAccountId: Id<'Account'>;
    }
  | {
      /** Into an investment: a net worth entry, which has no setting and is always savings (T1.6). */
      readonly kind: typeof TRANSFER_ANSWER.toInvestment;
      readonly entryId: Id<'Entry'>;
    }
  | { readonly kind: typeof TRANSFER_ANSWER.markedOut; readonly countsAs: CountsAs };

/** What each owning area answers, so none of them knows another (AD-3). */
export interface ClassifierAreas {
  readonly isFraud: (transaction: Transaction) => boolean;
  /** Null for an account the household module says nothing about, which counts as included. */
  readonly accountSettings: (accountId: Id<'Account'>) => HouseholdAccount | null;
  readonly transferOf: (ref: LineRef) => TransferAnswer | null;
  readonly isIncome: (categoryId: Id<'Category'>) => boolean;
}

/** A line with its place and how it counts. */
export interface ClassifiedLine {
  readonly ref: LineRef;
  readonly amount: Money;
  readonly treatment: Treatment;
}

/** What each step reads. */
interface Question {
  readonly transaction: Transaction;
  readonly line: TransactionLine;
  readonly ref: LineRef;
  readonly areas: ClassifierAreas;
}

/** One question to one area: a treatment decides, null passes the line on. */
type Step = (question: Question) => Treatment | null;

/** The order of AD-3. The first step that answers decides; a line none decides is spending. */
const STEPS: readonly Step[] = [
  confirmedFraud,
  excludedAccount,
  confirmedTransfer,
  markedTransferOut,
  incomeCategory,
];

/**
 * Decide how one line counts.
 * @param transaction - The transaction the line belongs to.
 * @param index - The line's position in it.
 * @param areas - The owning areas' answers.
 * @returns The treatment.
 * @throws {RangeError} When the transaction has no line there.
 */
export function classify(
  transaction: Transaction,
  index: number,
  areas: ClassifierAreas,
): Treatment {
  const line = transaction.lines[index];
  if (line === undefined) {
    throw new RangeError('The transaction has no such line');
  }
  const question = {
    transaction,
    line,
    ref: { transactionId: transaction.id, line: index },
    areas,
  };
  for (const step of STEPS) {
    const treatment = step(question);
    if (treatment !== null) {
      return treatment;
    }
  }
  return { kind: TREATMENT.spending, categoryId: line.categoryId };
}

/**
 * Classify every line dated in a month. Live views call it for an open month, and closing stores
 * what it returns.
 * @param model - The model.
 * @param month - The month.
 * @param transferOf - Transfer pairing's answers.
 * @returns Each line once, in model order.
 */
export function classifyMonth(
  model: BudgetModel,
  month: YearMonth,
  transferOf: ClassifierAreas['transferOf'],
): readonly ClassifiedLine[] {
  const areas = classifierAreas(model, transferOf);
  return model.transactions
    .filter((transaction) => yearMonthOf(transaction.date) === month)
    .flatMap((transaction) =>
      transaction.lines.map((line, index) => ({
        ref: { transactionId: transaction.id, line: index },
        amount: line.amount,
        treatment: classify(transaction, index, areas),
      })),
    );
}

/**
 * Read the areas' answers from the model.
 * @param model - The model.
 * @param transferOf - Transfer pairing's answers.
 * @returns The areas, with accounts and categories indexed once.
 */
export function classifierAreas(
  model: BudgetModel,
  transferOf: ClassifierAreas['transferOf'],
): ClassifierAreas {
  const settings = new Map(model.householdAccounts.map((account) => [account.id, account]));
  const income = new Set(
    model.categories
      .filter(({ id, parentId }) => id === INCOME_CATEGORY_ID || parentId === INCOME_CATEGORY_ID)
      .map(({ id }) => id),
  );
  return {
    isFraud: (transaction) => transaction.fraud !== null,
    accountSettings: (accountId) => settings.get(accountId) ?? null,
    transferOf,
    isIncome: (categoryId) => income.has(categoryId),
  };
}

/**
 * Step 1: confirmed fraud is in no total (I1.22).
 * @param question - The line.
 * @returns Excluded, or null.
 */
function confirmedFraud(question: Question): Treatment | null {
  return question.areas.isFraud(question.transaction)
    ? { kind: TREATMENT.excluded, reason: EXCLUDED_REASON.fraud }
    : null;
}

/**
 * Step 2: an excluded account's own lines are in no total (T1.4).
 * @param question - The line.
 * @returns Excluded, or null.
 */
function excludedAccount(question: Question): Treatment | null {
  return question.areas.accountSettings(question.transaction.accountId)?.includeInAnalysis === false
    ? { kind: TREATMENT.excluded, reason: EXCLUDED_REASON.account }
    : null;
}

/**
 * Step 3: a confirmed pair is neutral (T1.8), unless its money goes into an excluded account, whose
 * setting then decides (T1.5), or into an investment, which is savings (T1.6).
 * @param question - The line.
 * @returns The transfer's treatment, or null when the line is in none.
 */
function confirmedTransfer(question: Question): Treatment | null {
  const answer = question.areas.transferOf(question.ref);
  if (answer?.kind === TRANSFER_ANSWER.toInvestment) {
    return { kind: TREATMENT.savings };
  }
  if (answer?.kind !== TRANSFER_ANSWER.paired) {
    return null;
  }
  const other = question.areas.accountSettings(answer.otherAccountId);
  const intoExcluded = question.line.amount < 0 && other?.includeInAnalysis === false;
  return intoExcluded && other.transferTreatment !== TRANSFER_TREATMENT.notApplicable
    ? movedOut(other.transferTreatment, question.line)
    : { kind: TREATMENT.neutralTransfer };
}

/**
 * Step 4: a transfer out with no tracked destination counts as it was marked (T1.13).
 * @param question - The line.
 * @returns The marked treatment, or null.
 */
function markedTransferOut(question: Question): Treatment | null {
  const answer = question.areas.transferOf(question.ref);
  return answer?.kind === TRANSFER_ANSWER.markedOut
    ? movedOut(answer.countsAs, question.line)
    : null;
}

/**
 * Step 5: a line whose category is Income or under it.
 * @param question - The line.
 * @returns Income, or null.
 */
function incomeCategory(question: Question): Treatment | null {
  const { categoryId } = question.line;
  return categoryId !== null && question.areas.isIncome(categoryId)
    ? { kind: TREATMENT.income }
    : null;
}

/**
 * @param countsAs - Savings or spending.
 * @param line - The line that moved the money.
 * @returns The treatment; spending keeps the line's category.
 */
function movedOut(countsAs: CountsAs, line: TransactionLine): Treatment {
  return countsAs === TRANSFER_TREATMENT.savings
    ? { kind: TREATMENT.savings }
    : { kind: TREATMENT.spending, categoryId: line.categoryId };
}
