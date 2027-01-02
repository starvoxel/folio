// ------------------------------
// import-budget.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** A budget with three invented accounts and a bank file for one of them, for import tests. */

import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import type { BudgetModel } from '../../packages/core/src/budget/model.js';
import { createBudget } from '../../packages/core/src/budget/create-budget.js';
import { COMMAND_KIND } from '../../packages/core/src/commands/command-kind.js';
import type { Command } from '../../packages/core/src/commands/command.js';
import { fixedClock } from '../../packages/core/src/domain/clock.js';
import { id, type IdSource } from '../../packages/core/src/domain/id.js';
import { localDate } from '../../packages/core/src/domain/local-date.js';
import { BUNDLED_PROFILES } from '../../packages/core/src/modules/household/import/bundled-profiles.js';
import { readImportFile } from '../../packages/core/src/modules/household/import/import-file.js';
import { unwrapResult } from '../../packages/core/src/support/result.js';
import { run } from './run-command.js';
import { SHIPPED_REGISTRY } from '../../packages/core/src/startup.js';

/** The accounts of the import budget: one of each way a provider can meet the file's. */
export const IMPORT_ACCOUNT = {
  matching: { id: id<'Account'>('eeeeeeee-0000-4000-8000-000000000001'), name: 'Rainy day' },
  other: { id: id<'Account'>('eeeeeeee-0000-4000-8000-000000000002'), name: 'Everyday' },
  unset: { id: id<'Account'>('eeeeeeee-0000-4000-8000-000000000003'), name: 'Holiday' },
} as const;

/** The commands that add the three accounts. */
export const IMPORT_ACCOUNT_COMMANDS: readonly Command[] = [
  { ...IMPORT_ACCOUNT.matching, provider: 'EQ Bank' },
  { ...IMPORT_ACCOUNT.other, provider: 'TD' },
  { ...IMPORT_ACCOUNT.unset, provider: null },
].map(({ provider, ...account }) => ({
  kind: COMMAND_KIND.addAccount,
  ...account,
  type: 'savings',
  household: provider === null ? {} : { provider },
}));

/**
 * @param text - The text of an invented file, all ASCII.
 * @returns Its bytes.
 */
export function asciiBytes(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

/** The EQ Bank fixture as the import dialog holds it once read. */
export const CHOSEN_FILE = {
  name: 'eq-bank.csv',
  hash: 'f'.repeat(64),
  contents: unwrapResult(readImportFile(asciiBytes(eqBankCsv), BUNDLED_PROFILES)),
};

/** @returns A new budget holding the three accounts and no transactions. */
export function importBudget(): BudgetModel {
  return IMPORT_ACCOUNT_COMMANDS.reduce(
    (model, command) => run(model, command),
    createBudget('Household 2027', fixedClock(localDate('2026-12-24')), SHIPPED_REGISTRY),
  );
}

/** @returns An id source that counts, so every run draws the same ids. */
export function countingIds(): IdSource {
  let next = 0;
  return () => {
    next += 1;
    return `dddddddd-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}
