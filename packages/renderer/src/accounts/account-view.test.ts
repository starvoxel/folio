// ------------------------------
// account-view.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  applyCommand,
  BALANCE_KIND,
  COMMAND_KIND,
  createBudget,
  fixedClock,
  id,
  localDate,
  money,
  SHIPPED_REGISTRY,
  type BudgetModel,
  type Command,
  type CommandContext,
} from '@folio/core';
import { describe, expect, it } from 'vitest';

import { inventedTransaction } from '#tests/support/invented-transactions.js';

import {
  ACCOUNT_ACTION,
  accountLists,
  accountView,
  actionCommand,
  BALANCE_INPUT_FAILURE,
  enterBalanceCommand,
} from './account-view.js';

const today = localDate('2026-12-18');
const everyday = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const card = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000002');
const context: CommandContext = {
  lockedMonths: [],
  modulesReferencing: () => [],
  registry: SHIPPED_REGISTRY,
};

/**
 * @param commands - The commands to apply to a new budget, in order.
 * @returns The model after them.
 * @throws When a command is refused, which is a mistake in the test.
 */
function modelAfter(...commands: readonly Command[]): BudgetModel {
  return commands.reduce(
    (model, command) => {
      const applied = applyCommand(model, command, context);
      if (!applied.ok) {
        throw new Error(`Refused: ${applied.error.code}`);
      }
      return applied.value.model;
    },
    createBudget('Plan', fixedClock(today)),
  );
}

const addEveryday: Command = {
  kind: COMMAND_KIND.addAccount,
  id: everyday,
  name: 'Everyday',
  type: 'chequing',
};
const addCard: Command = {
  kind: COMMAND_KIND.addAccount,
  id: card,
  name: 'Visa',
  type: 'creditCard',
};
const archiveCard: Command = { kind: COMMAND_KIND.archiveAccount, id: card, on: today };
const setEveryday: Command = {
  kind: COMMAND_KIND.setStartingBalance,
  id: everyday,
  entered: money(12_550),
};

describe('accountLists', () => {
  describe('noAccounts', () => {
    it('returnsTwoEmptyLists', () => {
      expect(accountLists(modelAfter())).toEqual({ active: [], archived: [] });
    });
  });

  describe('oneArchivedAccount', () => {
    it('putsItInTheArchivedListOnly', () => {
      const lists = accountLists(modelAfter(addEveryday, addCard, archiveCard));
      expect(lists.active.map((summary) => summary.account.id)).toEqual([everyday]);
      expect(lists.archived.map((summary) => summary.account.id)).toEqual([card]);
    });
  });

  describe('anAccountWithHouseholdSettings', () => {
    it('carriesTheModulesFactsForTheRow', () => {
      const [row] = accountLists(modelAfter(addEveryday)).active;
      expect(row?.facts.map((fact) => fact.key)).toEqual(['provider', 'analysis', 'treatment']);
    });
  });
});

describe('accountView', () => {
  describe('anUnknownAccount', () => {
    it('returnsNull', () => {
      expect(accountView(modelAfter(addEveryday), card)).toBeNull();
    });
  });

  describe('anActiveAccountWithNoTransactions', () => {
    it('offersArchiveAndDelete', () => {
      expect(accountView(modelAfter(addEveryday), everyday)?.actions).toEqual([
        ACCOUNT_ACTION.archive,
        ACCOUNT_ACTION.delete,
      ]);
    });
  });

  describe('anAccountWithTransactions', () => {
    it('offersArchiveButNeverDeleteOrBalanceEntry', () => {
      const view = accountView(modelAfter(addEveryday), everyday, {
        knownBalances: [],
        transactions: [{ date: today, amount: money(-500) }],
      });
      expect(view?.actions).toEqual([ACCOUNT_ACTION.archive]);
      expect(view?.canEnterBalance).toBe(false);
    });
  });

  describe('anAccountWithOnlyAPendingTransaction', () => {
    it('offersArchiveButNeverDelete', () => {
      const held = { ...inventedTransaction(1, everyday, today), pending: true };
      const view = accountView({ ...modelAfter(addEveryday), transactions: [held] }, everyday);
      expect(view?.actions).toEqual([ACCOUNT_ACTION.archive]);
      expect(view?.canEnterBalance).toBe(true);
    });
  });

  describe('anArchivedAccount', () => {
    it('offersOnlyUnarchive', () => {
      const view = accountView(modelAfter(addCard, archiveCard), card);
      expect(view?.actions).toEqual([ACCOUNT_ACTION.unarchive]);
      expect(view?.canEnterBalance).toBe(false);
    });
  });

  describe('noBalanceKnown', () => {
    it('offersToEnterOne', () => {
      const view = accountView(modelAfter(addEveryday), everyday);
      expect(view?.detail.balance.kind).toBe(BALANCE_KIND.unknown);
      expect(view?.canEnterBalance).toBe(true);
    });
  });

  describe('aStartingBalance', () => {
    it('showsItAndOffersNoEntry', () => {
      const view = accountView(
        modelAfter(addEveryday, {
          kind: COMMAND_KIND.setStartingBalance,
          id: everyday,
          entered: money(12_550),
        }),
        everyday,
      );
      expect(view?.detail.balance).toMatchObject({ kind: BALANCE_KIND.known, amount: 12_550 });
      expect(view?.canEnterBalance).toBe(false);
    });
  });

  describe('anUndatedStartingBalance', () => {
    it('offersItForCorrectionAsTyped', () => {
      const view = accountView(modelAfter(addEveryday, setEveryday), everyday);
      expect(view?.correctableStartingBalance).toBe('125.50');
    });
  });

  describe('aCreditCardsAmountOwed', () => {
    it('offersItForCorrectionPositive', () => {
      const view = accountView(
        modelAfter(addCard, {
          kind: COMMAND_KIND.setStartingBalance,
          id: card,
          entered: money(300),
        }),
        card,
      );
      expect(view?.correctableStartingBalance).toBe('3.00');
    });
  });

  describe('aDatedStartingBalance', () => {
    it('offersNoCorrection', () => {
      const view = accountView(
        modelAfter(addEveryday, setEveryday, {
          kind: COMMAND_KIND.dateStartingBalance,
          id: everyday,
          on: today,
        }),
        everyday,
      );
      expect(view?.correctableStartingBalance).toBeNull();
    });
  });

  describe('anArchivedAccountWithAStartingBalance', () => {
    it('offersNoCorrection', () => {
      const view = accountView(
        modelAfter(
          addCard,
          { kind: COMMAND_KIND.setStartingBalance, id: card, entered: money(300) },
          archiveCard,
        ),
        card,
      );
      expect(view?.correctableStartingBalance).toBeNull();
    });
  });

  describe('aStartingBalanceAndTransactions', () => {
    it('offersNoCorrection', () => {
      const view = accountView(modelAfter(addEveryday, setEveryday), everyday, {
        knownBalances: [],
        transactions: [{ date: today, amount: money(-500) }],
      });
      expect(view?.correctableStartingBalance).toBeNull();
    });
  });

  describe('noStartingBalance', () => {
    it('offersNoCorrection', () => {
      expect(accountView(modelAfter(addEveryday), everyday)?.correctableStartingBalance).toBeNull();
    });
  });
});

describe('actionCommand', () => {
  describe('eachAction', () => {
    it('isAcceptedByTheModelItWasOfferedFor', () => {
      const active = modelAfter(addEveryday);
      const archived = modelAfter(addCard, archiveCard);
      expect(
        applyCommand(active, actionCommand(ACCOUNT_ACTION.archive, everyday, today), context).ok,
      ).toBe(true);
      expect(
        applyCommand(active, actionCommand(ACCOUNT_ACTION.delete, everyday, today), context).ok,
      ).toBe(true);
      expect(
        applyCommand(archived, actionCommand(ACCOUNT_ACTION.unarchive, card, today), context).ok,
      ).toBe(true);
    });
  });

  describe('archive', () => {
    it('archivesFromToday', () => {
      expect(actionCommand(ACCOUNT_ACTION.archive, everyday, today)).toEqual({
        kind: COMMAND_KIND.archiveAccount,
        id: everyday,
        on: today,
      });
    });
  });
});

describe('enterBalanceCommand', () => {
  describe('aPlainAmount', () => {
    it('setsTheStartingBalance', () => {
      expect(enterBalanceCommand(everyday, ' 125.50 ')).toEqual({
        ok: true,
        value: { kind: COMMAND_KIND.setStartingBalance, id: everyday, entered: 12_550 },
      });
    });
  });

  describe('emptyInput', () => {
    it('failsAsEmpty', () => {
      expect(enterBalanceCommand(everyday, '  ')).toEqual({
        ok: false,
        error: BALANCE_INPUT_FAILURE.empty,
      });
    });
  });

  describe('textThatIsNotAnAmount', () => {
    it('failsAsInvalid', () => {
      expect(enterBalanceCommand(everyday, '12,50')).toEqual({
        ok: false,
        error: BALANCE_INPUT_FAILURE.invalid,
      });
    });
  });
});
