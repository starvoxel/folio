// ------------------------------
// stage-import.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { performance } from 'node:perf_hooks';

import { describe, expect, it } from 'vitest';

import { SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { id } from '../../packages/core/src/domain/id.js';
import { localDate, yearMonth, type LocalDate } from '../../packages/core/src/domain/local-date.js';
import { money, moneyToDecimalString } from '../../packages/core/src/domain/money.js';
import { unwrapResult } from '../../packages/core/src/support/result.js';
import { readCsv } from '../../packages/core/src/modules/household/import/csv-reader.js';
import { NULL_SEAMS } from '../../packages/core/src/modules/household/import/import-seams.js';
import {
  DEFAULT_PENDING_CLEAR_DAYS,
  DEFAULT_PENDING_DAYS,
} from '../../packages/core/src/modules/household/household-preferences.js';
import type { HeldPending } from '../../packages/core/src/modules/household/import/pending-match.js';
import { readStatement } from '../../packages/core/src/modules/household/import/read-statement.js';
import {
  stageImport,
  type ExistingTransaction,
  type StagingInput,
} from '../../packages/core/src/modules/household/import/stage-import.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS } from '../../packages/core/src/modules/household/import/suspicious-checks.js';

// Plan milestone 2's proposed bound for staging on a CI runner.
const STAGING_BUDGET_MS = 1_000;
const FILE_ROWS = 5_000;
const EXISTING_ROWS = 30_000;
const REIMPORTED_ROWS = 1_000;
const PENDING_ROWS = 300;
const SEED = 0x5eed_f011;
const MS_PER_DAY = 86_400_000;

const ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-0000000000aa');
const OTHER_ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-0000000000bb');

// Invented merchants. Daily ones form repeat runs; the rest spread the merchant norms.
const DAILY_MERCHANTS = ['Corner Cafe', 'Transit Pass Top Up'];
const MERCHANTS = [
  'Grocer North',
  'Grocer South',
  'Hardware Hut',
  'Bookshop',
  'Pharmacy Plus',
  'Fuel Stop',
  'Pizza Place',
  'Streaming Service',
  'Phone Company',
  'Pet Supplies',
  'Garden Centre',
  'Cinema',
];

/**
 * A seeded pseudo-random source (mulberry32), so every run stages the same data.
 * @param seed - The starting state.
 * @returns A function giving numbers in [0, 1).
 */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** One invented row before it becomes a transaction or a CSV line. */
interface InventedRow {
  readonly date: LocalDate;
  readonly description: string;
  readonly cents: number;
}

/**
 * Invent rows spread evenly over a date range, mostly charges, with a payday every 14 days.
 * @param random - The seeded source.
 * @param count - How many rows.
 * @param from - The first date.
 * @param days - How many days the rows span.
 * @returns The rows, in date order.
 */
function inventRows(
  random: () => number,
  count: number,
  from: LocalDate,
  days: number,
): readonly InventedRow[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  return Array.from({ length: count }, (_unused, index) => {
    const day = Math.floor((index * days) / count);
    const date = localDate(new Date(start + day * MS_PER_DAY).toISOString().slice(0, 10));
    const pick = random();
    if (day % 14 === 0 && pick < 0.05) {
      return { date, description: 'Employer Payroll', cents: 250_000 };
    }
    const pool = pick < 0.3 ? DAILY_MERCHANTS : MERCHANTS;
    const description = pool[Math.floor(random() * pool.length)] ?? 'Corner Cafe';
    return { date, description, cents: -Math.floor(200 + random() * 20_000) };
  });
}

/**
 * Write invented rows as a file in the invented signed layout, with every 100th row pending.
 * @param rows - The rows.
 * @returns The CSV text.
 */
function toCsv(rows: readonly InventedRow[]): string {
  const lines = rows.map(
    ({ date, description, cents }, index) =>
      `${date},${description},,${moneyToDecimalString(money(cents))},${index % 100 === 0 ? 'Pending' : 'Posted'}`,
  );
  return ['Posted Date,Payee,Memo,Amount,Status', ...lines].join('\n');
}

/**
 * Build the large staging input: 30,000 earlier transactions (a tenth in another account) up to
 * the end of November 2026, and a 5,000-row file that re-imports the account's last 1,000 of them
 * (duplicates, in a locked month) and adds December.
 * @returns The input, with the file already read.
 */
function largeInput(): StagingInput {
  const random = seeded(SEED);
  const earlier = inventRows(random, EXISTING_ROWS, localDate('2024-01-01'), 1_065);
  const accountOf = (index: number): typeof ACCOUNT_ID =>
    index % 10 === 0 ? OTHER_ACCOUNT_ID : ACCOUNT_ID;
  const existing: readonly ExistingTransaction[] = earlier.map(
    ({ date, description, cents }, index) => ({
      accountId: accountOf(index),
      date,
      description,
      amount: money(cents),
      pending: false,
    }),
  );
  const held = inventRows(random, PENDING_ROWS, localDate('2026-11-25'), 20).map(
    ({ date, description, cents }, index): HeldPending => ({
      id: id<'Transaction'>(`7a000000-0000-4000-8000-${String(index).padStart(12, '0')}`),
      date,
      description,
      amount: money(cents),
      isSplit: false,
      isUncategorized: false,
      seenOn: localDate('2026-12-01'),
      lockedMonth: null,
      pairLockedMonth: null,
      decisionLockedMonth: null,
    }),
  );
  const reimported = earlier
    .filter((_row, index) => accountOf(index) === ACCOUNT_ID)
    .slice(-REIMPORTED_ROWS);
  const added = inventRows(random, FILE_ROWS - REIMPORTED_ROWS, localDate('2026-12-01'), 31);
  const csv = toCsv([...reimported, ...added]);
  return {
    account: {
      id: ACCOUNT_ID,
      provider: SIGNED_PROFILE.id,
      coveredThrough: localDate('2026-11-30'),
    },
    profile: SIGNED_PROFILE,
    rows: unwrapResult(readStatement(unwrapResult(readCsv(csv)), SIGNED_PROFILE)),
    existing,
    held,
    pendingMatchDays: DEFAULT_PENDING_DAYS,
    pendingClearDays: DEFAULT_PENDING_CLEAR_DAYS,
    importedOn: localDate('2026-12-31'),
    lockedMonths: [yearMonth('2026-11')],
    thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
    seams: NULL_SEAMS,
  };
}

describe('stageImport', () => {
  describe('largeFileAgainstALargeBudget', () => {
    it('finishesWithinTheBudget', () => {
      const input = largeInput();
      const started = performance.now();
      const draft = stageImport(input);
      const elapsed = performance.now() - started;
      expect(draft.ok).toBe(true);
      expect(elapsed).toBeLessThan(STAGING_BUDGET_MS);
    });
  });
});
