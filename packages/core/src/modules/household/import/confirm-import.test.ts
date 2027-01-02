// ------------------------------
// confirm-import.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import eqBankCsv from '#tests/fixtures/csv/providers/eq-bank.csv?raw';
import { SIGNED_PROFILE } from '#tests/support/csv-import-profiles.js';
import type { BudgetModel } from '../../../budget/model.js';
import { createBudget } from '../../../budget/create-budget.js';
import { applyCommand } from '../../../commands/apply-command.js';
import {
  GLOBAL_SCOPE,
  applyChangeSet,
  invertChangeSet,
  withoutMonths,
} from '../../../commands/change-set.js';
import { COMMAND_KIND } from '../../../commands/command-kind.js';
import type { Command, CommandContext } from '../../../commands/command.js';
import { FAILURE } from '../../../commands/failure.js';
import { checkLocks } from '../../../commands/lock-guard.js';
import { fixedClock } from '../../../domain/clock.js';
import { inventedCategoryId, inventedRuleId } from '#tests/support/invented-rules.js';
import { id, type IdSource } from '../../../domain/id.js';
import {
  dayBefore,
  localDate,
  yearMonth,
  yearMonthOf,
  type YearMonth,
} from '../../../domain/local-date.js';
import { money } from '../../../domain/money.js';
import { SHIPPED_REGISTRY } from '../../../startup.js';
import { OBSERVATION_SOURCE } from '../../../shared/observation.js';
import { unwrapResult } from '../../../support/result.js';
import { accountActivity, coveredThrough } from '../account-balance.js';
import { DEFAULT_PENDING_CLEAR_DAYS, DEFAULT_PENDING_DAYS } from '../household-preferences.js';
import { CATEGORY_SET_BY } from '../transaction.js';
import { BUNDLED_PROFILES } from './bundled-profiles.js';
import { confirmImportCommand, knownBalancesOf } from './confirm-import.js';
import { readCsv } from './csv-reader.js';
import { NULL_SEAMS } from './import-seams.js';
import { readStatement, STATEMENT_ROW_KIND, type TransactionRow } from './read-statement.js';
import { stageImport, type ImportDraft, type StagingInput } from './stage-import.js';
import { DEFAULT_SUSPICIOUS_THRESHOLDS, SUSPICIOUS_CODE } from './suspicious-checks.js';

const ACCOUNT_ID = id<'Account'>('00000000-0000-4000-8000-000000000001');
const FILE_HASH = 'f'.repeat(64);
const NOVEMBER = yearMonth('2026-11');
const DECEMBER = yearMonth('2026-12');
const EQ_PROFILE = BUNDLED_PROFILES.find((profile) => profile.id === 'eq-bank') ?? SIGNED_PROFILE;
const eqRows = unwrapResult(readStatement(unwrapResult(readCsv(eqBankCsv)), EQ_PROFILE));

/**
 * @param start - Where the count starts, so two sources can draw different ids.
 * @returns An id source that counts, so every run draws the same ids.
 */
function countingIds(start = 0): IdSource {
  let next = start;
  return () => {
    next += 1;
    return `dddddddd-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}

/**
 * @param lockedMonths - The months that are locked.
 * @returns A command context with those locks.
 */
function contextWith(lockedMonths: readonly YearMonth[] = []): CommandContext {
  return {
    lockedMonths,
    carriedModules: {},
    registry: SHIPPED_REGISTRY,
  };
}

/**
 * @param model - The model.
 * @param command - A command that must succeed.
 * @returns The new model.
 */
function run(model: BudgetModel, command: Command): BudgetModel {
  return unwrapResult(applyCommand(model, command, contextWith())).model;
}

const withAccount = run(
  createBudget('Household 2027', fixedClock(localDate('2026-11-01')), SHIPPED_REGISTRY),
  {
    kind: COMMAND_KIND.addAccount,
    id: ACCOUNT_ID,
    name: 'Savings',
    type: 'savings',
    household: { provider: EQ_PROFILE.id },
  },
);

/**
 * Stage the EQ Bank fixture for the account.
 * @param overrides - Staging fields to change.
 * @returns The draft.
 */
function stage(overrides: Partial<StagingInput> = {}): ImportDraft {
  return unwrapResult(
    stageImport({
      account: { id: ACCOUNT_ID, provider: EQ_PROFILE.id, coveredThrough: null },
      profile: EQ_PROFILE,
      rows: eqRows,
      existing: [],
      held: [],
      pendingMatchDays: DEFAULT_PENDING_DAYS,
      pendingClearDays: DEFAULT_PENDING_CLEAR_DAYS,
      importedOn: localDate('2026-12-31'),
      lockedMonths: [],
      thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
      seams: NULL_SEAMS,
      ...overrides,
    }),
  );
}

/**
 * Build a draft from invented rows with balances, as staging would give them.
 * @param rows - Date, amount and balance in cents, in file order.
 * @returns The draft.
 */
function draftOf(rows: readonly (readonly [string, number, number])[]): ImportDraft {
  const posted = rows.map(([date, cents, balance], index): TransactionRow => ({
    kind: STATEMENT_ROW_KIND.posted,
    line: index + 2,
    raw: '',
    date: localDate(date),
    description: 'Invented shop',
    amount: money(cents),
    balance: money(balance),
    currency: null,
    merchantCategory: null,
  }));
  return stage({ rows: posted });
}

const draft = stage();
const command = confirmImportCommand(draft, FILE_HASH, countingIds());
const confirmed = unwrapResult(applyCommand(withAccount, command, contextWith()));
const novemberRows = command.transactions.filter((row) => yearMonthOf(row.date) === NOVEMBER);

describe('confirmImportCommand', () => {
  describe('aStagedFile', () => {
    it('makesOneTransactionPerIncludedRowInFileOrder', () => {
      const included = draft.rows.filter((row) => row.isIncluded);
      expect(
        command.transactions.map(({ date, amount, description, source }) => ({
          date,
          amount,
          description,
          line: source.line,
        })),
      ).toEqual(
        included.map(({ date, amount, description, line }) => ({
          date,
          amount,
          description,
          line,
        })),
      );
    });

    it('fingerprintsEachRowWithTheFileHashAndRawText', () => {
      expect(command.transactions[0]?.source).toEqual({
        fileHash: FILE_HASH,
        line: draft.rows[0]?.line,
        raw: draft.rows[0]?.raw,
      });
    });

    it('keepsTheBanksCategory', () => {
      const rows = draft.rows.map((row) => ({ ...row, merchantCategory: 'Fuel' }));
      const { transactions } = confirmImportCommand({ ...draft, rows }, FILE_HASH, countingIds());
      expect(new Set(transactions.map((row) => row.merchantCategory))).toEqual(new Set(['Fuel']));
    });

    it('givesEachTransactionOneUncategorizedLineForItsAmount', () => {
      expect(
        command.transactions.every(
          (row) =>
            row.lines.length === 1 &&
            row.lines[0]?.amount === row.amount &&
            row.lines[0].setBy === CATEGORY_SET_BY.none,
        ),
      ).toBe(true);
    });
  });

  describe('aRowThePersonSkipped', () => {
    it('isNotAdded', () => {
      const skipped = draft.rows[0];
      const choices = {
        ...draft,
        rows: draft.rows.map((row) => (row === skipped ? { ...row, isIncluded: false } : row)),
      };
      const lines = confirmImportCommand(choices, FILE_HASH, countingIds()).transactions.map(
        (row) => row.source.line,
      );
      expect(lines).not.toContain(skipped?.line);
    });
  });

  describe('aSuspiciousRow', () => {
    it('keepsItsCodesUndismissed', () => {
      const flagged = {
        ...draft,
        rows: draft.rows.map((row, index) =>
          index === 0 ? { ...row, suspicious: [SUSPICIOUS_CODE.foreignCurrency] } : row,
        ),
      };
      expect(
        confirmImportCommand(flagged, FILE_HASH, countingIds()).transactions[0]?.suspicious,
      ).toEqual({ codes: [SUSPICIOUS_CODE.foreignCurrency], dismissed: false });
    });
  });

  describe('aRuleSuggestion', () => {
    it('setsTheLineCategoryAsSetByARule', () => {
      const match = { ruleId: inventedRuleId(1), categoryId: inventedCategoryId(1) };
      const suggested = stage({
        seams: { ...NULL_SEAMS, rules: { suggestCategories: (rows) => rows.map(() => match) } },
      });
      expect(
        confirmImportCommand(suggested, FILE_HASH, countingIds()).transactions[0]?.lines,
      ).toEqual([{ amount: suggested.rows[0]?.amount, ...match, setBy: CATEGORY_SET_BY.rule }]);
    });
  });

  describe('aFileWithABalanceColumn', () => {
    it('keepsTheBalancesAsImportedObservations', () => {
      expect(command.knownBalances.map(({ subject, source }) => ({ subject, source }))).toEqual([
        { subject: ACCOUNT_ID, source: OBSERVATION_SOURCE.imported },
        { subject: ACCOUNT_ID, source: OBSERVATION_SOURCE.imported },
      ]);
    });
  });
});

describe('knownBalancesOf', () => {
  describe('aNewestFirstFile', () => {
    it('keepsEachMonthsLatestDayClosingBalance', () => {
      expect(knownBalancesOf(draft).map(({ date, balance }) => [date, balance])).toEqual([
        ['2026-11-30', money(415_935)],
        ['2026-12-23', money(375_618)],
      ]);
    });
  });

  describe('anOldestFirstFileWithTwoRowsOnItsLastDay', () => {
    it('keepsTheLaterRow', () => {
      const rows = draftOf([
        ['2026-11-02', -100, 900],
        ['2026-11-05', -200, 700],
        ['2026-11-05', -300, 400],
      ]);
      expect(knownBalancesOf(rows).map(({ balance }) => balance)).toEqual([money(400)]);
    });
  });

  describe('aOneDayFile', () => {
    it('findsTheClosingRowFromTheBalances', () => {
      const rows = draftOf([
        ['2026-11-05', -300, 400],
        ['2026-11-05', -200, 700],
      ]);
      expect(knownBalancesOf(rows).map(({ balance }) => balance)).toEqual([money(400)]);
    });

    it('keepsNoneWhenTheBalancesDoNotChain', () => {
      const rows = draftOf([
        ['2026-11-05', -300, 400],
        ['2026-11-05', -200, 9_999],
      ]);
      expect(knownBalancesOf(rows)).toEqual([]);
    });
  });

  describe('aLockedMonth', () => {
    it('keepsNoBalanceInIt', () => {
      const locked = stage({ lockedMonths: [NOVEMBER] });
      expect(knownBalancesOf(locked).map(({ date }) => date)).toEqual(['2026-12-23']);
    });
  });

  describe('aFileWithoutBalances', () => {
    it('keepsNone', () => {
      const rows = stage({ rows: eqRows.map((row) => ({ ...row, balance: null })) });
      expect(knownBalancesOf(rows)).toEqual([]);
    });
  });
});

describe('applyCommand', () => {
  describe('confirmImport', () => {
    it('addsExactlyThePreviewedRows', () => {
      expect(confirmed.model.transactions).toEqual(command.transactions);
    });

    it('addsTheKnownBalances', () => {
      expect(confirmed.model.observations).toEqual(command.knownBalances);
    });

    it('tagsEachRecordWithItsMonthAndTheAccountWithNone', () => {
      expect(new Set(confirmed.changeSet.parts.map((part) => part.scope))).toEqual(
        new Set([NOVEMBER, DECEMBER, GLOBAL_SCOPE]),
      );
    });

    it('movesCoveredThroughToTheLatestRow', () => {
      expect(coveredThrough(accountActivity(confirmed.model, ACCOUNT_ID))).toBe('2026-12-23');
    });
  });

  describe('anAccountWithAnUndatedStartingBalance', () => {
    const start = run(withAccount, {
      kind: COMMAND_KIND.setStartingBalance,
      id: ACCOUNT_ID,
      entered: money(100_000),
    });
    const outcome = unwrapResult(applyCommand(start, command, contextWith()));

    it('datesItTheDayBeforeTheFirstRow', () => {
      const first = command.transactions.map((row) => row.date).sort()[0];
      const dated = outcome.model.accounts[0]?.startingBalance?.on;
      expect(dated).toBe(first === undefined ? null : dayBefore(first));
    });

    it('losesTheDateAgainWhenUndone', () => {
      expect(
        applyChangeSet(outcome.model, invertChangeSet(outcome.changeSet), SHIPPED_REGISTRY),
      ).toEqual(start);
    });

    it('keepsTheDateWhenTheFirstMonthClosedBeforeTheUndo', () => {
      const undo = invertChangeSet(withoutMonths(outcome.changeSet, [NOVEMBER]));
      expect(applyChangeSet(outcome.model, undo, SHIPPED_REGISTRY).accounts).toEqual(
        outcome.model.accounts,
      );
    });

    it('staysUndatedWhenNoRowIsAdded', () => {
      const none = run(start, { ...command, transactions: [] });
      expect(none.accounts).toEqual(start.accounts);
    });
  });

  describe('anAccountWithNoProvider', () => {
    it('takesTheFilesProvider', () => {
      const bare = {
        ...withAccount,
        householdAccounts: withAccount.householdAccounts.map((settings) => ({
          ...settings,
          provider: null,
        })),
      };
      const after = run(bare, command);
      expect(after.householdAccounts).toEqual(confirmed.model.householdAccounts);
    });
  });

  describe('confirmImportThenUndo', () => {
    it('restoresTheModel', () => {
      const undone = applyChangeSet(
        confirmed.model,
        invertChangeSet(confirmed.changeSet),
        SHIPPED_REGISTRY,
      );
      expect(undone).toEqual(withAccount);
    });
  });

  describe('undoAfterAMonthClosed', () => {
    it('removesOnlyTheOpenMonthsRecords', () => {
      const undo = invertChangeSet(withoutMonths(confirmed.changeSet, [NOVEMBER]));
      expect(checkLocks(undo, [NOVEMBER]).ok).toBe(true);
      const undone = applyChangeSet(confirmed.model, undo, SHIPPED_REGISTRY);
      expect(undone.transactions).toEqual(novemberRows);
      expect(undone.observations.map((row) => row.date)).toEqual(['2026-11-30']);
      expect(coveredThrough(accountActivity(undone, ACCOUNT_ID))).toBe('2026-11-30');
    });
  });

  describe('aRowForcedIntoALockedMonth', () => {
    it('isRefusedByTheLockGuard', () => {
      const result = applyCommand(withAccount, command, contextWith([NOVEMBER]));
      expect(!result.ok && result.error).toEqual({ code: FAILURE.monthLocked, months: [NOVEMBER] });
    });
  });

  describe('theSameBalancesTwice', () => {
    it('addsThemOnce', () => {
      const again = confirmImportCommand(draft, FILE_HASH, countingIds(100));
      const twice = unwrapResult(
        applyCommand(confirmed.model, { ...again, transactions: [] }, contextWith()),
      );
      expect(twice.model.observations).toHaveLength(command.knownBalances.length);
    });
  });

  describe('anIdAlreadyInUse', () => {
    it('isRefused', () => {
      const result = applyCommand(confirmed.model, command, contextWith());
      expect(!result.ok && result.error).toEqual({ code: FAILURE.duplicateId });
    });
  });

  describe('anUnknownAccount', () => {
    it('isRefused', () => {
      const result = applyCommand(
        createBudget('Empty', fixedClock(localDate('2026-11-01')), SHIPPED_REGISTRY),
        command,
        contextWith(),
      );
      expect(!result.ok && result.error).toEqual({ code: FAILURE.unknownAccount });
    });
  });

  describe('anArchivedAccount', () => {
    it('isRefused', () => {
      const archived = run(withAccount, {
        kind: COMMAND_KIND.archiveAccount,
        id: ACCOUNT_ID,
        on: localDate('2026-11-02'),
      });
      const result = applyCommand(archived, command, contextWith());
      expect(!result.ok && result.error).toEqual({ code: FAILURE.accountArchived });
    });
  });

  describe('anyChoiceOfRowsAndLocks', () => {
    it('confirmThenUndoRestoresTheModel', () => {
      fc.assert(
        fc.property(
          fc.array(fc.boolean(), { minLength: draft.rows.length, maxLength: draft.rows.length }),
          fc.subarray([NOVEMBER, DECEMBER]),
          (keep, locked) => {
            const staged = stage({ lockedMonths: locked });
            const chosen = {
              ...staged,
              rows: staged.rows.map((row, index) => ({
                ...row,
                isIncluded: row.isIncluded && (keep[index] ?? false),
              })),
            };
            const outcome = unwrapResult(
              applyCommand(
                withAccount,
                confirmImportCommand(chosen, FILE_HASH, countingIds()),
                contextWith(locked),
              ),
            );
            expect(
              applyChangeSet(outcome.model, invertChangeSet(outcome.changeSet), SHIPPED_REGISTRY),
            ).toEqual(withAccount);
          },
        ),
      );
    });
  });
});

describe('pendingRowsOfAFile', () => {
  describe('listedAboveThePostedOnesOfAnEarlierToLaterFile', () => {
    it('doNotHideWhichWayTheFileRuns', () => {
      const listed = draftOf([
        ['2026-12-09', -100, 0],
        ['2026-12-01', -200, 5_000],
        ['2026-12-03', -300, 4_700],
        ['2026-12-03', -400, 4_300],
      ]);
      const rows = listed.rows.map((row, index) =>
        index === 0 ? { ...row, isPending: true, balance: null } : row,
      );
      expect(knownBalancesOf({ ...listed, rows }).map((row) => row.amount)).toEqual([-400]);
    });
  });

  describe('confirmed', () => {
    it('stayPending', () => {
      const rows = draft.rows.map((row) => ({ ...row, isPending: true }));
      const { transactions } = confirmImportCommand({ ...draft, rows }, FILE_HASH, countingIds());
      expect(transactions.every((row) => row.pending)).toBe(true);
    });
  });

  describe('postedLater', () => {
    it('takeTheBanksCategoryAndTheRuleOfThePostedRow', () => {
      const [first] = draft.rows;
      if (first === undefined) {
        throw new Error('The test draft is not empty');
      }
      const pendingMatch = {
        transactionId: id<'Transaction'>('eeeeeeee-0000-4000-8000-0000000000e1'),
        date: first.date,
        description: first.description,
        amount: first.amount,
        isSure: true,
        lockedMonth: null,
        pairLockedMonth: null,
        changesSplit: false,
        isUncategorized: false,
      };
      const category = {
        ruleId: id<'Rule'>('ffffffff-0000-4000-8000-0000000000f1'),
        categoryId: id<'Category'>('cccccccc-0000-4000-8000-0000000000c1'),
      };
      const said = { merchantCategory: 'Fuel', suggestedCategory: category };
      const row = { ...first, ...said, pendingMatch, isReplacing: true };
      const made = confirmImportCommand({ ...draft, rows: [row] }, FILE_HASH, countingIds());
      expect(made.replacements).toMatchObject([{ merchantCategory: 'Fuel', category }]);
    });
  });
});
