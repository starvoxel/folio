// ------------------------------
// import-account.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import { OWN_PROFILE, SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import { asciiBytes, countingIds } from '#tests/support/import-budget.js';
import { run } from '#tests/support/run-command.js';
import type { BudgetModel } from '../../../budget/model.js';
import { createBudget } from '../../../budget/create-budget.js';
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
import { readImportFile, type ImportFile } from './import-file.js';
import { STAGING_FAILURE } from './import-failures.js';
import { NULL_SEAMS } from './import-seams.js';
import {
  copyProfile,
  DATE_FORMAT,
  LAYOUT_KIND,
  layoutColumns,
  type ProviderProfile,
} from './provider-profile.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS } from './suspicious-checks.js';
import { SHIPPED_REGISTRY } from '../../../startup.js';

const EVERYDAY = id<'Account'>('00000000-0000-4000-8000-000000000001');
const SAVINGS = id<'Account'>('00000000-0000-4000-8000-000000000002');
const OLD = id<'Account'>('00000000-0000-4000-8000-000000000003');
const TODAY = localDate('2026-12-24');
const FILE_HASH = 'f'.repeat(64);
const PROFILES = [...BUNDLED_PROFILES, SIGNED_PROFILE];
const file = unwrapResult(readImportFile(asciiBytes(eqBankCsv), PROFILES));
const SETTINGS = {
  importedOn: localDate('2026-12-31'),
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
    createBudget('Household 2027', fixedClock(TODAY), SHIPPED_REGISTRY),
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
      expect(suggestAccount(accounts, file)).toBeNull();
    });
  });

  describe('twoAccountsWithTheProvider', () => {
    const model = budgetWith(file.profile.id, file.profile.name);

    it('suggestsTheFirstBeforeAnyImport', () => {
      const suggested = suggestAccount(importAccounts(model, PROFILES), file);
      expect(suggested?.account.id).toBe(EVERYDAY);
    });

    it('suggestsTheOneLastImportedIntoEvenWithOlderData', () => {
      const ids = countingIds();
      const older = { ...file, rows: file.rows.slice(-1) };
      const importInto = (
        before: BudgetModel,
        accountId: typeof EVERYDAY,
        from: ImportFile,
      ): BudgetModel => {
        const draft = unwrapResult(
          stageForAccount(before, from, listed(before, accountId), SETTINGS),
        );
        return run(before, confirmImportCommand(draft, FILE_HASH, ids));
      };
      const suggestedIn = (after: BudgetModel): string | undefined =>
        suggestAccount(importAccounts(after, PROFILES), file)?.account.id;
      const first = importInto(model, EVERYDAY, file);
      expect(suggestedIn(first)).toBe(EVERYDAY);
      expect(suggestedIn(importInto(first, SAVINGS, older))).toBe(SAVINGS);
    });
  });
});

describe('stageForAccount', () => {
  describe('anAccountWithAnotherProvider', () => {
    it('isRefusedWhetherOrNotAProfileMatchesIt', () => {
      for (const provider of [SIGNED_PROFILE.id, 'Maple Bank']) {
        const model = budgetWith(provider, null);
        const staged = stageForAccount(model, file, listed(model, EVERYDAY), SETTINGS);
        expect(!staged.ok && staged.error).toBe(STAGING_FAILURE.providerMismatch);
      }
    });
  });

  describe('anAccountWithTheProfileThatTheFilesOwnCopies', () => {
    it('isSuggestedAndStagedWithTheCopy', () => {
      const copied = { ...file, profile: OWN_PROFILE, alternatives: [file.profile] };
      const model = budgetWith(null, file.profile.id);
      const accounts = importAccounts(model, PROFILES);
      expect(suggestAccount(accounts, copied)?.account.id).toBe(SAVINGS);
      const draft = unwrapResult(stageForAccount(model, copied, listed(model, SAVINGS), SETTINGS));
      expect(draft.providerId).toBe(OWN_PROFILE.id);
    });
  });

  describe('aCopyThatWasEdited', () => {
    const copy = copyProfile(file.profile, 'My EQ', () => 'cccccccc-0000-4000-8000-000000000002');
    const headers = layoutColumns(copy.layout);
    const { balance, ...withoutBalance } = copy.columns;
    const edits: Readonly<Record<string, readonly [ProviderProfile, string]>> = {
      anExtraColumn: [
        { ...copy, layout: { kind: LAYOUT_KIND.header, headers: [...headers, 'Currency'] } },
        eqBankCsv.trimEnd().replace(/$/gmu, ',CAD').replace(',CAD', ',Currency'),
      ],
      anotherDateFormat: [
        {
          ...copy,
          columns: {
            ...copy.columns,
            date: { column: 'Transfer date', format: DATE_FORMAT.slashYearFirst },
          },
        },
        eqBankCsv.replace(/(\d{4})-(\d\d)-(\d\d)/gu, '$1/$2/$3'),
      ],
      noBalanceColumn: [
        {
          ...copy,
          layout: {
            kind: LAYOUT_KIND.header,
            headers: headers.filter((name) => name !== balance),
          },
          columns: withoutBalance,
        },
        eqBankCsv,
      ],
    };

    it('importsForAccountsOfEither', () => {
      for (const [edited, csv] of Object.values(edits)) {
        const profiles = [...BUNDLED_PROFILES, edited];
        const read = unwrapResult(readImportFile(asciiBytes(csv), profiles));
        expect(read.profile).toBe(edited);
        for (const provider of [file.profile.id, edited.id]) {
          const model = budgetWith(provider, null);
          const [account] = importAccounts(model, profiles);
          expect(suggestAccount(importAccounts(model, profiles), read)).toEqual(account);
          const staged =
            account === undefined ? null : stageForAccount(model, read, account, SETTINGS);
          expect(staged?.ok).toBe(true);
        }
      }
    });
  });

  describe('anAccountWithNoProvider', () => {
    it('isStagedWithTheFilesProvider', () => {
      const model = budgetWith(null, null);
      const draft = unwrapResult(stageForAccount(model, file, listed(model, EVERYDAY), SETTINGS));
      expect(draft.providerId).toBe(file.profile.id);
    });
  });
});
