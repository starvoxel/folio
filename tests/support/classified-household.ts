// ------------------------------
// classified-household.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * An invented household whose every line has a stated treatment: the shared answer sheet for the
 * classifier and whatever builds totals on it.
 */

import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { createBudget } from '../../packages/core/src/budget/create-budget.js';
import { fixedClock } from '../../packages/core/src/domain/clock.js';
import { id, type Id } from '../../packages/core/src/domain/id.js';
import { localDate } from '../../packages/core/src/domain/local-date.js';
import { money, sumMoney } from '../../packages/core/src/domain/money.js';
import { INCOME_CATEGORY_ID } from '../../packages/core/src/modules/household/category.js';
import {
  EXCLUDED_REASON,
  TRANSFER_ANSWER,
  TREATMENT,
  type TransferAnswer,
  type Treatment,
} from '../../packages/core/src/modules/household/classify.js';
import {
  TRANSFER_TREATMENT,
  type HouseholdAccount,
} from '../../packages/core/src/modules/household/household-account.js';
import {
  lineByHand,
  type LineRef,
  type Transaction,
} from '../../packages/core/src/modules/household/transaction.js';
import { inventedTransaction } from './invented-transactions.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';

const account = (n: number): Id<'Account'> =>
  id<'Account'>(`ac000000-0000-4000-8000-${String(n).padStart(12, '0')}`);
const category = (n: number): Id<'Category'> =>
  id<'Category'>(`ca000000-0000-4000-8000-${String(n).padStart(12, '0')}`);

/** The accounts of the household, by what they are for. */
export const HOUSEHOLD_ACCOUNT = {
  chequing: account(1),
  card: account(2),
  /** Excluded; money moved in counts as savings. */
  nestEgg: account(3),
  /** Excluded; money moved in counts as spending. */
  mortgage: account(4),
} as const;

/** The categories of the household. */
export const HOUSEHOLD_CATEGORY = {
  salary: category(1),
  groceries: category(2),
  housing: category(3),
} as const;

const INCLUDED = {
  includeInAnalysis: true,
  transferTreatment: TRANSFER_TREATMENT.notApplicable,
  importOrder: null,
} as const;
const SETTINGS: readonly HouseholdAccount[] = [
  { id: HOUSEHOLD_ACCOUNT.chequing, provider: null, ...INCLUDED },
  { id: HOUSEHOLD_ACCOUNT.card, provider: null, ...INCLUDED },
  {
    id: HOUSEHOLD_ACCOUNT.nestEgg,
    provider: null,
    includeInAnalysis: false,
    transferTreatment: TRANSFER_TREATMENT.savings,
    importOrder: null,
  },
  {
    id: HOUSEHOLD_ACCOUNT.mortgage,
    provider: null,
    includeInAnalysis: false,
    transferTreatment: TRANSFER_TREATMENT.spending,
    importOrder: null,
  },
];

/** One transaction of the answer sheet, before it is given an id. */
interface Entry {
  readonly on: Id<'Account'>;
  readonly lines: readonly {
    readonly cents: number;
    readonly category: Id<'Category'> | null;
    readonly answer: Treatment;
    readonly transfer?: TransferAnswer;
  }[];
  readonly fraud?: boolean;
}

const spending = (categoryId: Id<'Category'> | null): Treatment => ({
  kind: TREATMENT.spending,
  categoryId,
});
const pairedWith = (otherAccountId: Id<'Account'>): TransferAnswer => ({
  kind: TRANSFER_ANSWER.paired,
  otherAccountId,
});
const toInvestment: TransferAnswer = {
  kind: TRANSFER_ANSWER.toInvestment,
  entryId: id<'Entry'>('e7000000-0000-4000-8000-000000000001'),
};
const { chequing, card, nestEgg, mortgage } = HOUSEHOLD_ACCOUNT;
const { salary, groceries, housing } = HOUSEHOLD_CATEGORY;
const fraud: Treatment = { kind: TREATMENT.excluded, reason: EXCLUDED_REASON.fraud };
const offBooks: Treatment = { kind: TREATMENT.excluded, reason: EXCLUDED_REASON.account };
const income: Treatment = { kind: TREATMENT.income };
const savings: Treatment = { kind: TREATMENT.savings };
const neutral: Treatment = { kind: TREATMENT.neutralTransfer };

/** Every entry by what it shows, with the treatment AD-3 gives each line. */
const ENTRIES = {
  pay: { on: chequing, lines: [{ cents: 300_000, category: salary, answer: income }] },
  shopping: {
    on: card,
    lines: [{ cents: -8_250, category: groceries, answer: spending(groceries) }],
  },
  refund: { on: card, lines: [{ cents: 1_250, category: groceries, answer: spending(groceries) }] },
  uncategorized: { on: card, lines: [{ cents: -999, category: null, answer: spending(null) }] },
  split: {
    on: card,
    lines: [
      { cents: -4_000, category: groceries, answer: spending(groceries) },
      { cents: -1_500, category: housing, answer: spending(housing) },
    ],
  },
  fraudOnCard: {
    on: card,
    fraud: true,
    lines: [{ cents: -50_000, category: groceries, answer: fraud }],
  },
  fraudThatIsAlsoPaired: {
    on: chequing,
    fraud: true,
    lines: [{ cents: -700, category: null, answer: fraud, transfer: pairedWith(nestEgg) }],
  },
  fraudOnAnExcludedAccount: {
    on: nestEgg,
    fraud: true,
    lines: [{ cents: -4_400, category: null, answer: fraud }],
  },
  cardPaymentOut: {
    on: chequing,
    lines: [{ cents: -9_000, category: null, answer: neutral, transfer: pairedWith(card) }],
  },
  cardPaymentIn: {
    on: card,
    lines: [{ cents: 9_000, category: null, answer: neutral, transfer: pairedWith(chequing) }],
  },
  toSavings: {
    on: chequing,
    lines: [
      {
        cents: -20_000,
        category: null,
        answer: savings,
        transfer: pairedWith(nestEgg),
      },
    ],
  },
  toAnInvestment: {
    on: chequing,
    lines: [{ cents: -30_000, category: null, answer: savings, transfer: toInvestment }],
  },
  pairedThoughCategorizedAsIncome: {
    on: chequing,
    lines: [{ cents: 6_100, category: salary, answer: neutral, transfer: pairedWith(card) }],
  },
  markedThoughCategorizedAsIncome: {
    on: chequing,
    lines: [
      {
        cents: -7_300,
        category: salary,
        answer: savings,
        transfer: { kind: TRANSFER_ANSWER.markedOut, countsAs: TRANSFER_TREATMENT.savings },
      },
    ],
  },
  intoSavings: {
    on: nestEgg,
    lines: [{ cents: 20_000, category: null, answer: offBooks, transfer: pairedWith(chequing) }],
  },
  backFromSavings: {
    on: chequing,
    lines: [{ cents: 5_000, category: null, answer: neutral, transfer: pairedWith(nestEgg) }],
  },
  mortgagePayment: {
    on: chequing,
    lines: [
      {
        cents: -150_000,
        category: housing,
        answer: spending(housing),
        transfer: pairedWith(mortgage),
      },
    ],
  },
  interestOnSavings: {
    on: nestEgg,
    lines: [{ cents: 310, category: salary, answer: offBooks }],
  },
  markedAsSavings: {
    on: chequing,
    lines: [
      {
        cents: -10_000,
        category: null,
        answer: savings,
        transfer: { kind: TRANSFER_ANSWER.markedOut, countsAs: TRANSFER_TREATMENT.savings },
      },
    ],
  },
  markedAsSpending: {
    on: chequing,
    lines: [
      {
        cents: -2_500,
        category: null,
        answer: spending(null),
        transfer: { kind: TRANSFER_ANSWER.markedOut, countsAs: TRANSFER_TREATMENT.spending },
      },
    ],
  },
} as const satisfies Readonly<Record<string, Entry>>;

/** The names of the household's transactions. */
export type HouseholdEntry = keyof typeof ENTRIES;

const ORDERED: readonly Entry[] = Object.values(ENTRIES);

/**
 * @param name - An entry of the answer sheet.
 * @returns Its transaction in the household.
 */
export function householdTransaction(name: HouseholdEntry): Transaction {
  const entry: Entry = ENTRIES[name];
  return transactionOf(entry, ORDERED.indexOf(entry));
}

/**
 * @param name - An entry of the answer sheet.
 * @returns The stated treatment of each of its lines.
 */
export function statedAnswers(name: HouseholdEntry): readonly Treatment[] {
  return ENTRIES[name].lines.map((line) => line.answer);
}

/** The stated treatment of every line, in the household's order. */
export const ALL_ANSWERS: readonly Treatment[] = ORDERED.flatMap((entry) =>
  entry.lines.map((line) => line.answer),
);

const start = createBudget('Household 2027', fixedClock(localDate('2026-11-01')), SHIPPED_REGISTRY);

/** The household as a model, every transaction in November 2026. */
export const CLASSIFIED_HOUSEHOLD: BudgetModel = {
  ...start,
  accounts: SETTINGS.map(({ id: accountId }, index) => ({
    id: accountId,
    name: `Account ${String(index + 1)}`,
    type: 'chequing',
    owners: [],
    archivePeriods: [],
    startingBalance: null,
  })),
  householdAccounts: SETTINGS,
  categories: [
    ...start.categories,
    { id: salary, name: 'Pay', parentId: INCOME_CATEGORY_ID, isArchived: false },
    { id: groceries, name: 'Groceries', parentId: null, isArchived: false },
    { id: housing, name: 'Housing', parentId: null, isArchived: false },
  ],
  transactions: ORDERED.map(transactionOf),
};

/**
 * Transfer pairing's stated answer for a line of the household.
 * @param ref - The line.
 * @returns The answer, or null when the line is in no transfer.
 */
export function householdTransferOf(ref: LineRef): TransferAnswer | null {
  const at = CLASSIFIED_HOUSEHOLD.transactions.findIndex((row) => row.id === ref.transactionId);
  return ORDERED[at]?.lines[ref.line]?.transfer ?? null;
}

/**
 * @param entry - An entry of the answer sheet.
 * @param index - Makes its id distinct.
 * @returns The transaction, its amount the sum of its lines.
 */
function transactionOf(entry: Entry, index: number): Transaction {
  return {
    ...inventedTransaction(index, entry.on),
    amount: sumMoney(entry.lines.map((line) => money(line.cents))),
    lines: entry.lines.map((line) => lineByHand(money(line.cents), line.category)),
    fraud: entry.fraud === true ? { note: 'Not ours' } : null,
  };
}
