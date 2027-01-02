// ------------------------------
// audit.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { inventedTransaction } from '#tests/support/invented-transactions.js';
import { createBudget } from '../budget/create-budget.js';
import { fixedClock } from '../domain/clock.js';
import { id } from '../domain/id.js';
import { localDate, yearMonth } from '../domain/local-date.js';
import { money } from '../domain/money.js';
import { SHIPPED_REGISTRY } from '../startup.js';
import { OBSERVATION_SOURCE } from '../shared/observation.js';
import { unwrapResult } from '../support/result.js';
import { applyCommand } from './apply-command.js';
import { CATEGORY_COMMAND } from '../modules/household/category-commands.js';
import { TRANSACTION_COMMAND } from '../modules/household/transaction-commands.js';
import { TRANSFER_COMMAND } from '../modules/household/transfer-commands.js';
import { TRANSFER_DECISION, TRANSFER_DESTINATION } from '../modules/household/transfer-decision.js';
import { auditEntryFor } from './audit.js';
import { AUDIT_CHANGE } from './audited-entity.js';
import { GLOBAL_SCOPE, PART_KIND, invertChangeSet } from './change-set.js';
import { COMMAND_KIND } from './command-kind.js';
import type { Command, CommandContext } from './command.js';
import { HOUSEHOLD_CHANGE } from '../modules/household/changes.js';

const AT = 1_798_000_000_000;
const clock = fixedClock(localDate('2026-12-19'), AT);
const ACCOUNT_ID = id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001');
const PROVIDER_ID = 'maple-bank';
/** What the audit log keeps of a chequing account's settings; an import changes neither. */
const ANALYSIS_SETTINGS = { includeInAnalysis: true, transferTreatment: 'notApplicable' };
const NOTE = 'Not my purchase';
const context: CommandContext = {
  lockedMonths: [],
  carriedModules: {},
  registry: SHIPPED_REGISTRY,
};
const transaction = inventedTransaction(0, ACCOUNT_ID);
const balance = {
  id: id<'Observation'>('bbbbbbbb-0000-4000-8000-000000000001'),
  subject: ACCOUNT_ID,
  date: transaction.date,
  value: money(12_345),
  source: OBSERVATION_SOURCE.imported,
};
const withAccount = unwrapResult(
  applyCommand(
    createBudget('Household 2027', clock, SHIPPED_REGISTRY),
    {
      kind: COMMAND_KIND.addAccount,
      id: ACCOUNT_ID,
      name: 'Everyday',
      type: 'chequing',
      household: { provider: PROVIDER_ID },
    },
    context,
  ),
).model;
const confirm: Command = {
  kind: TRANSACTION_COMMAND.confirmImport,
  accountId: ACCOUNT_ID,
  providerId: PROVIDER_ID,
  transactions: [transaction],
  importedOn: localDate('2026-12-31'),
  relisted: [],
  cleared: [],
  replacements: [],
  knownBalances: [balance],
};
const confirmed = unwrapResult(applyCommand(withAccount, confirm, context));
const entry = auditEntryFor(confirm.kind, confirmed.changeSet, clock, SHIPPED_REGISTRY);

describe('auditEntryFor', () => {
  describe('aConfirmedImport', () => {
    it('recordsWhenTheCommandAndItsMonths', () => {
      expect(entry).toMatchObject({
        at: AT,
        command: TRANSACTION_COMMAND.confirmImport,
        undo: false,
        months: [yearMonth('2026-11')],
      });
    });

    it('recordsEachRecordAddedWithItsMoneyFields', () => {
      expect(entry.entities).toEqual([
        {
          kind: HOUSEHOLD_CHANGE.transaction,
          id: transaction.id,
          change: AUDIT_CHANGE.added,
          before: null,
          after: { amount: transaction.amount, categories: [null], fraud: false, pending: false },
        },
        {
          kind: PART_KIND.observation,
          id: balance.id,
          change: AUDIT_CHANGE.added,
          before: null,
          after: { value: balance.value },
        },
        {
          kind: HOUSEHOLD_CHANGE.householdAccount,
          id: ACCOUNT_ID,
          change: AUDIT_CHANGE.changed,
          before: ANALYSIS_SETTINGS,
          after: ANALYSIS_SETTINGS,
        },
      ]);
    });

    it('carriesNoDescriptionOrRawText', () => {
      const text = JSON.stringify(entry);
      expect([
        text.includes(transaction.description),
        text.includes(transaction.source.raw),
      ]).toEqual([false, false]);
    });
  });

  describe('anImportAcrossMonths', () => {
    const spread: Command = {
      kind: TRANSACTION_COMMAND.confirmImport,
      accountId: ACCOUNT_ID,
      providerId: PROVIDER_ID,
      transactions: [
        inventedTransaction(1, ACCOUNT_ID, localDate('2026-10-03')),
        inventedTransaction(2, ACCOUNT_ID, localDate('2026-11-04')),
        inventedTransaction(3, ACCOUNT_ID, localDate('2026-11-05')),
      ],
      importedOn: localDate('2026-12-31'),
      relisted: [],
      cleared: [],
      replacements: [],
      knownBalances: [],
    };
    const summary = auditEntryFor(
      spread.kind,
      unwrapResult(applyCommand(withAccount, spread, context)).changeSet,
      clock,
      SHIPPED_REGISTRY,
    ).summary;

    it('summarisesTheRowsAddedPerMonth', () => {
      expect(summary).toEqual([
        {
          kind: HOUSEHOLD_CHANGE.transaction,
          scope: yearMonth('2026-10'),
          change: AUDIT_CHANGE.added,
          count: 1,
        },
        {
          kind: HOUSEHOLD_CHANGE.transaction,
          scope: yearMonth('2026-11'),
          change: AUDIT_CHANGE.added,
          count: 2,
        },
        {
          kind: HOUSEHOLD_CHANGE.householdAccount,
          scope: GLOBAL_SCOPE,
          change: AUDIT_CHANGE.changed,
          count: 1,
        },
      ]);
    });

    it('summarisesNoDescriptionOrRawText', () => {
      const text = JSON.stringify(summary);
      expect(
        spread.transactions.flatMap((row) => [
          text.includes(row.description),
          text.includes(row.source.raw),
        ]),
      ).toEqual([false, false, false, false, false, false]);
    });
  });

  describe('anUndoneImport', () => {
    it('recordsEachRecordRemovedAndTheAccountPutBack', () => {
      const undo = auditEntryFor(
        confirm.kind,
        invertChangeSet(confirmed.changeSet),
        clock,
        SHIPPED_REGISTRY,
        true,
      );
      expect([undo.undo, undo.entities.map((entity) => entity.change)]).toEqual([
        true,
        [AUDIT_CHANGE.changed, AUDIT_CHANGE.removed, AUDIT_CHANGE.removed],
      ]);
    });
  });

  describe('aConfirmedFraud', () => {
    it('recordsTheMarkButNotTheNote', () => {
      const fraud: Command = {
        kind: TRANSACTION_COMMAND.confirmFraud,
        id: transaction.id,
        note: NOTE,
      };
      const marked = unwrapResult(applyCommand(confirmed.model, fraud, context));
      const recorded = auditEntryFor(fraud.kind, marked.changeSet, clock, SHIPPED_REGISTRY);
      expect(recorded.entities[0]).toMatchObject({
        change: AUDIT_CHANGE.changed,
        before: { fraud: false },
        after: { fraud: true },
      });
      expect(JSON.stringify(recorded).includes(NOTE)).toBe(false);
    });

    it('summarisesOneTransactionChangedWithoutTheNote', () => {
      const fraud: Command = {
        kind: TRANSACTION_COMMAND.confirmFraud,
        id: transaction.id,
        note: NOTE,
      };
      const marked = unwrapResult(applyCommand(confirmed.model, fraud, context));
      const { summary } = auditEntryFor(fraud.kind, marked.changeSet, clock, SHIPPED_REGISTRY);
      expect([summary, JSON.stringify(summary).includes(NOTE)]).toEqual([
        [
          {
            kind: HOUSEHOLD_CHANGE.transaction,
            scope: yearMonth('2026-11'),
            change: AUDIT_CHANGE.changed,
            count: 1,
          },
        ],
        false,
      ]);
    });
  });

  describe('aMarkedTransferOut', () => {
    it('recordsWhatWasDecided', () => {
      const mark: Command = {
        kind: TRANSFER_COMMAND.markTransferOut,
        id: id<'TransferDecision'>('de000000-0000-4000-8000-000000000001'),
        from: { transactionId: transaction.id, line: 0 },
        destination: { kind: TRANSFER_DESTINATION.savings },
      };
      const { changeSet } = unwrapResult(applyCommand(confirmed.model, mark, context));
      expect(auditEntryFor(mark.kind, changeSet, clock, SHIPPED_REGISTRY).entities).toEqual([
        {
          kind: HOUSEHOLD_CHANGE.transferDecision,
          id: mark.id,
          change: AUDIT_CHANGE.added,
          before: null,
          after: {
            transfer: TRANSFER_DECISION.markedOut,
            transferTo: TRANSFER_DESTINATION.savings,
          },
        },
      ]);
    });
  });

  describe('aChangedTransferTreatment', () => {
    it('recordsTheTreatmentBeforeAndAfter', () => {
      const update: Command = {
        kind: COMMAND_KIND.updateAccount,
        id: ACCOUNT_ID,
        changes: { household: { includeInAnalysis: false, transferTreatment: 'savings' } },
      };
      const changed = unwrapResult(applyCommand(withAccount, update, context));
      expect(
        auditEntryFor(update.kind, changed.changeSet, clock, SHIPPED_REGISTRY).entities.find(
          (entity) => entity.kind === HOUSEHOLD_CHANGE.householdAccount,
        ),
      ).toMatchObject({
        change: AUDIT_CHANGE.changed,
        before: { includeInAnalysis: true, transferTreatment: 'notApplicable' },
        after: { includeInAnalysis: false, transferTreatment: 'savings' },
      });
    });
  });

  describe('aPartThatIsNotOneRecord', () => {
    it('isRecordedByItsKindAlone', () => {
      const disable: Command = { kind: COMMAND_KIND.disableModule, module: 'networth' };
      const changed = unwrapResult(applyCommand(withAccount, disable, context));
      expect(
        auditEntryFor(disable.kind, changed.changeSet, clock, SHIPPED_REGISTRY).entities,
      ).toEqual([
        {
          kind: PART_KIND.enabledModules,
          id: null,
          change: AUDIT_CHANGE.changed,
          before: null,
          after: null,
        },
      ]);
    });
  });

  describe('anEmptyChangeSet', () => {
    it('recordsNoEntitiesAndAnEmptySummary', () => {
      const empty = auditEntryFor(
        CATEGORY_COMMAND.applyTemplate,
        { parts: [], touchedMonths: [] },
        clock,
        SHIPPED_REGISTRY,
      );
      expect([empty.entities, empty.summary]).toEqual([[], []]);
    });
  });
});
