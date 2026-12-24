// ------------------------------
// import-account.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import { SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { run } from '#tests/support/run-command.js';
import { createBudget, type BudgetModel } from '../../../budget/model.js';
import { COMMAND_KIND } from '../../../commands/command-kind.js';
import { fixedClock } from '../../../domain/clock.js';
import { id } from '../../../domain/id.js';
import { localDate } from '../../../domain/local-date.js';
import { unwrapResult } from '../../../support/result.js';
import { BUNDLED_PROFILES } from './bundled-profiles.js';
import { confirmImportCommand } from './confirm-import.js';
import {
  importAccounts,
  profileOfProvider,
  stageForAccount,
  suggestAccount,
  type ImportAccount,
} from './import-account.js';
import { readImportFile } from './import-file.js';
import { STAGING_FAILURE } from './import-failures.js';
import { NULL_SEAMS } from './import-seams.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS } from './suspicious-checks.js';

const EVERYDAY = id<'Account'>('00000000-0000-4000-8000-000000000001');
const SAVINGS = id<'Account'>('00000000-0000-4000-8000-000000000002');
const OLD = id<'Account'>('00000000-0000-4000-8000-000000000003');
const TODAY = localDate('2026-12-24');
const FILE_HASH = 'f'.repeat(64);
const PROFILES = [...BUNDLED_PROFILES, SIGNED_PROFILE];
const file = unwrapResult(
  readImportFile(
    Uint8Array.from(eqBankCsv, (char) => char.charCodeAt(0)),
    PROFILES,
  ),
);
const SETTINGS = {
  lockedMonths: [],
  thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
  seams: NULL_SEAMS,
};

/**
 * @param everyday - The provider of the everyday account.
 * @param savings - The provider of the savings account.
 * @returns A budget with both accounts and an archived one that uses the file's provider.
 */
function budgetWith(everyday: string | null, savings: string | null): BudgetModel {
  const accounts = [
    { id: EVERYDAY, name: 'Everyday', provider: everyday },
    { id: SAVINGS, name: 'Rainy day', provider: savings },
    { id: OLD, name: 'Closed', provider: file.profile.id },
  ];
  const added = accounts.reduce(
    (model, { id: accountId, name, provider }) =>
      run(model, {
        kind: COMMAND_KIND.addAccount,
        id: accountId,
        name,
        type: 'savings',
        household: provider === null ? {} : { provider },
      }),
    createBudget('Household 2027', fixedClock(TODAY)),
  );
  return run(added, { kind: COMMAND_KIND.archiveAccount, id: OLD, on: TODAY });
}

/**
 * @param model - The budget.
 * @param accountId - One of its accounts.
 * @returns The account as the import dialog lists it.
 * @throws {Error} When it is not listed.
 */
function listed(model: BudgetModel, accountId: typeof EVERYDAY): ImportAccount {
  const found = importAccounts(model, PROFILES).find(({ account }) => account.id === accountId);
  if (found === undefined) {
    throw new Error('Not listed');
  }
  return found;
}

describe('profileOfProvider', () => {
  describe('aProviderTypedByHand', () => {
    it('matchesTheIdOrTheNameWhateverTheCaseAndSpacing', () => {
      const { id: profileId, name } = file.profile;
      expect(profileOfProvider(profileId, PROFILES)).toBe(file.profile);
      expect(profileOfProvider(`  ${name.toUpperCase()} `, PROFILES)).toBe(file.profile);
    });
  });

  describe('noProviderOrAnUnknownOne', () => {
    it('returnsNull', () => {
      expect(profileOfProvider(null, PROFILES)).toBeNull();
      expect(profileOfProvider('Maple Bank', PROFILES)).toBeNull();
    });
  });
});

describe('importAccounts', () => {
  describe('anArchivedAccount', () => {
    it('isLeftOut', () => {
      const accounts = importAccounts(budgetWith(null, null), PROFILES);
      expect(accounts.map(({ account }) => account.id)).toEqual([EVERYDAY, SAVINGS]);
    });
  });

  describe('anAccountTheHouseholdDoesNotTrack', () => {
    it('isLeftOut', () => {
      const model = { ...budgetWith(null, null), householdAccounts: [] };
      expect(importAccounts(model, PROFILES)).toEqual([]);
    });
  });
});

describe('suggestAccount', () => {
  describe('noAccountWithTheProvider', () => {
    it('suggestsNone', () => {
      const accounts = importAccounts(budgetWith(null, SIGNED_PROFILE.id), PROFILES);
      expect(suggestAccount(accounts, file.profile)).toBeNull();
    });
  });

  describe('twoAccountsWithTheProvider', () => {
    const model = budgetWith(file.profile.id, file.profile.name);

    it('suggestsTheFirstBeforeAnyImport', () => {
      const suggested = suggestAccount(importAccounts(model, PROFILES), file.profile);
      expect(suggested?.account.id).toBe(EVERYDAY);
    });

    it('suggestsTheOneWithTheLatestData', () => {
      const draft = unwrapResult(stageForAccount(model, file, listed(model, SAVINGS), SETTINGS));
      let next = 0;
      const command = confirmImportCommand(draft, FILE_HASH, () => {
        next += 1;
        return `dddddddd-0000-4000-8000-${String(next).padStart(12, '0')}`;
      });
      const suggested = suggestAccount(importAccounts(run(model, command), PROFILES), file.profile);
      expect(suggested?.account.id).toBe(SAVINGS);
    });
  });
});

describe('stageForAccount', () => {
  describe('anAccountWithAnotherProvider', () => {
    it('isRefused', () => {
      const model = budgetWith(SIGNED_PROFILE.id, null);
      const staged = stageForAccount(model, file, listed(model, EVERYDAY), SETTINGS);
      expect(!staged.ok && staged.error).toBe(STAGING_FAILURE.providerMismatch);
    });
  });

  describe('anAccountWhoseProviderNoProfileMatches', () => {
    it('isStagedWithTheFilesProvider', () => {
      const model = budgetWith('Maple Bank', null);
      for (const accountId of [EVERYDAY, SAVINGS]) {
        const draft = unwrapResult(
          stageForAccount(model, file, listed(model, accountId), SETTINGS),
        );
        expect(draft.providerId).toBe(file.profile.id);
      }
    });
  });
});
