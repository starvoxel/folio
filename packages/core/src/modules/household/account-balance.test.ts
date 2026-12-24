// ------------------------------
// account-balance.test.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { SHIPPED_REGISTRY } from '../../startup.js';
import { describe, expect, it } from 'vitest';

import { fixedClock } from '../../domain/clock.js';
import { id } from '../../domain/id.js';
import { localDate } from '../../domain/local-date.js';
import { money } from '../../domain/money.js';
import { applyCommand } from '../../commands/apply-command.js';
import { COMMAND_KIND } from '../../commands/command-kind.js';
import type { Command } from '../../commands/command.js';
import type { Account } from '../../shared/account.js';
import {
  accountActivity,
  accountDetail,
  BALANCE_KIND,
  BALANCE_SOURCE,
  coveredThrough,
  currentBalance,
  pickableAccounts,
  snapshotAccountSettings,
  type AccountActivity,
  type KnownBalance,
  type PostedAmount,
} from './account-balance.js';
import type { HouseholdAccount } from './household-account.js';
import type { BudgetModel } from '../../budget/model.js';
import { createBudget } from '../../budget/create-budget.js';
import { OBSERVATION_SOURCE } from '../../shared/observation.js';
import { inventedTransaction } from '#tests/support/invented-transactions.js';

const accountId = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const account: Account = {
  id: accountId,
  name: 'Everyday',
  type: 'chequing',
  owners: [],
  archivePeriods: [],
  startingBalance: null,
};
const household: HouseholdAccount = {
  id: accountId,
  provider: 'RBC',
  includeInAnalysis: true,
  transferTreatment: 'notApplicable',
};
const day = localDate;
const posted = (date: string, cents: number): PostedAmount => ({
  date: day(date),
  amount: money(cents),
});
const known = (date: string, cents: number, source: KnownBalance['source']): KnownBalance => ({
  date: day(date),
  amount: money(cents),
  source,
});
const activity = (
  knownBalances: KnownBalance[],
  transactions: PostedAmount[],
): AccountActivity => ({ knownBalances, transactions });

describe('currentBalance', () => {
  describe('nothingKnown', () => {
    it('saysUnknownWithOrWithoutTransactions', () => {
      expect(currentBalance(account, activity([], []))).toEqual({ kind: BALANCE_KIND.unknown });
      expect(currentBalance(account, activity([], [posted('2026-03-01', 500)]))).toEqual({
        kind: BALANCE_KIND.unknown,
      });
    });
  });

  describe('aKnownBalanceAndLaterTransactions', () => {
    it('addsOnlyTheTransactionsAfterItsDate', () => {
      const result = currentBalance(
        account,
        activity(
          [known('2026-03-10', 100_00, BALANCE_SOURCE.csv)],
          [
            posted('2026-03-09', 999),
            posted('2026-03-10', 888),
            posted('2026-03-11', -25_00),
            posted('2026-03-15', 5_00),
          ],
        ),
      );
      expect(result).toEqual({
        kind: BALANCE_KIND.known,
        amount: money(100_00 - 25_00 + 5_00),
        asOf: day('2026-03-15'),
        basedOn: BALANCE_SOURCE.csv,
      });
    });
  });

  describe('severalKnownBalances', () => {
    it('usesTheLatestAndPrefersTheConfirmedOneOnTheSameDate', () => {
      const result = currentBalance(
        account,
        activity(
          [
            known('2026-03-01', 1, BALANCE_SOURCE.csv),
            known('2026-03-10', 200_00, BALANCE_SOURCE.csv),
            known('2026-03-10', 300_00, BALANCE_SOURCE.confirmed),
          ],
          [],
        ),
      );
      expect(result).toMatchObject({ amount: money(300_00), basedOn: BALANCE_SOURCE.confirmed });
    });
  });

  describe('aDatedStartingBalance', () => {
    it('countsAsAKnownBalance', () => {
      const withStart: Account = {
        ...account,
        startingBalance: { amount: money(50_00), on: day('2026-02-28') },
      };
      const result = currentBalance(withStart, activity([], [posted('2026-03-02', 10_00)]));
      expect(result).toEqual({
        kind: BALANCE_KIND.known,
        amount: money(60_00),
        asOf: day('2026-03-02'),
        basedOn: BALANCE_SOURCE.starting,
      });
    });
  });

  describe('anUndatedStartingBalance', () => {
    it('isUsedOnlyWhileThereAreNoTransactions', () => {
      const withStart: Account = {
        ...account,
        startingBalance: { amount: money(50_00), on: null },
      };
      expect(currentBalance(withStart, activity([], []))).toEqual({
        kind: BALANCE_KIND.known,
        amount: money(50_00),
        asOf: null,
        basedOn: BALANCE_SOURCE.starting,
      });
      expect(currentBalance(withStart, activity([], [posted('2026-03-02', 1)]))).toEqual({
        kind: BALANCE_KIND.unknown,
      });
    });
  });
});

describe('coveredThrough', () => {
  describe('someTransactions', () => {
    it('isTheLatestDate', () => {
      expect(
        coveredThrough(
          activity([], [posted('2026-03-02', 1), posted('2026-04-01', 1), posted('2026-03-30', 1)]),
        ),
      ).toBe('2026-04-01');
    });
  });

  describe('noTransactions', () => {
    it('isNull', () => {
      expect(coveredThrough(activity([known('2026-03-01', 1, BALANCE_SOURCE.csv)], []))).toBeNull();
    });
  });
});

describe('accountActivity', () => {
  const otherId = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
  const base = createBudget('Household 2027', fixedClock(day('2026-11-01')));

  describe('aModelWithTransactionsAndBalances', () => {
    it('readsOnlyTheAccountsOwnWithEachSourceAsABalanceSource', () => {
      const mine = inventedTransaction(0, accountId, day('2026-11-04'));
      const model: BudgetModel = {
        ...base,
        transactions: [mine, inventedTransaction(1, otherId)],
        observations: [
          {
            id: id<'Observation'>('bbbbbbbb-0000-4000-8000-000000000001'),
            subject: accountId,
            date: day('2026-11-04'),
            value: money(1_000),
            source: OBSERVATION_SOURCE.imported,
          },
          {
            id: id<'Observation'>('bbbbbbbb-0000-4000-8000-000000000002'),
            subject: otherId,
            date: day('2026-11-05'),
            value: money(2_000),
            source: OBSERVATION_SOURCE.entered,
          },
        ],
      };
      expect(accountActivity(model, accountId)).toEqual(
        activity(
          [known('2026-11-04', 1_000, BALANCE_SOURCE.csv)],
          [{ date: mine.date, amount: mine.amount }],
        ),
      );
    });
  });

  describe('aModelWithNothingForTheAccount', () => {
    it('isEmpty', () => {
      expect(accountActivity(base, accountId)).toEqual(activity([], []));
    });
  });
});

describe('accountDetail', () => {
  describe('anAccountWithActivity', () => {
    it('showsBalanceCoveredThroughTypeProviderAndAnalysisSetting', () => {
      const detail = accountDetail(
        account,
        household,
        activity([known('2026-03-10', 100_00, BALANCE_SOURCE.csv)], [posted('2026-03-12', 1_00)]),
      );
      expect(detail).toEqual({
        type: 'chequing',
        household: { provider: 'RBC', includeInAnalysis: true, transferTreatment: 'notApplicable' },
        archived: false,
        balance: {
          kind: BALANCE_KIND.known,
          amount: money(101_00),
          asOf: day('2026-03-12'),
          basedOn: BALANCE_SOURCE.csv,
        },
        coveredThrough: day('2026-03-12'),
      });
    });
  });

  describe('anAccountWithNoBalanceKnown', () => {
    it('saysSoSoTheScreenCanOfferToEnterOne', () => {
      expect(accountDetail(account, household, activity([], [])).balance).toEqual({
        kind: BALANCE_KIND.unknown,
      });
    });
  });
});

const empty = createBudget('x', fixedClock(localDate('2026-11-28')));
const context = {
  lockedMonths: [],
  modulesReferencing: () => [],
  registry: SHIPPED_REGISTRY,
  isCategoryUsed: () => false,
};

/**
 * @param model - A model.
 * @param command - A command that must succeed.
 * @returns The new model.
 */
function run(model: BudgetModel, command: Command): BudgetModel {
  const result = applyCommand(model, command, context);
  if (!result.ok) {
    throw new Error(`Refused: ${result.error.code}`);
  }
  return result.value.model;
}

describe('pickableAccounts', () => {
  describe('anArchivedAccount', () => {
    it('isLeftOutUntilItIsUnarchived', () => {
      const two = [1, 2].reduce(
        (model, n) =>
          run(model, {
            kind: COMMAND_KIND.addAccount,
            id: id<'Account'>(`aaaaaaaa-0000-4000-8000-00000000000${String(n)}`),
            name: `A${String(n)}`,
            type: 'chequing',
          }),
        empty,
      );
      const first = two.accounts[0]?.id ?? accountId;
      const archived = run(two, {
        kind: COMMAND_KIND.archiveAccount,
        id: first,
        on: day('2026-03-10'),
      });
      expect(pickableAccounts(archived).map((a) => a.name)).toEqual(['A2']);
      const back = run(archived, {
        kind: COMMAND_KIND.unarchiveAccount,
        id: first,
        on: day('2026-04-01'),
      });
      expect(pickableAccounts(back).map((a) => a.name)).toEqual(['A1', 'A2']);
    });
  });
});

describe('snapshotAccountSettings', () => {
  describe('aSnapshotTakenBeforeAnEdit', () => {
    it('staysAsItWasWhenTheLiveAccountChanges', () => {
      const model = run(empty, {
        kind: COMMAND_KIND.addAccount,
        id: accountId,
        name: 'Everyday',
        type: 'chequing',
      });
      const frozen = snapshotAccountSettings(model);
      const edited = run(model, {
        kind: COMMAND_KIND.updateAccount,
        id: accountId,
        changes: { household: { includeInAnalysis: false, transferTreatment: 'spending' } },
      });
      expect(frozen).toEqual([
        { id: accountId, includeInAnalysis: true, transferTreatment: 'notApplicable' },
      ]);
      expect(snapshotAccountSettings(edited)).toEqual([
        { id: accountId, includeInAnalysis: false, transferTreatment: 'spending' },
      ]);
    });
  });
});
