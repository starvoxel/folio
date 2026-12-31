// ------------------------------
// mapping-step.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import {
  AMOUNT_KIND,
  DATE_FORMAT,
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  IMPORT_FAILURE_CODE,
  NULL_SEAMS,
  readTableToMatch,
  stageForAccount,
  localDate,
} from '@folio/core';
import { describe, expect, it } from 'vitest';

import unmatchedCsv from '#tests/fixtures/csv/unmatched-layout.csv?raw';
import { asciiBytes, importBudget } from '#tests/support/import-budget.js';
import { PROFILE_PROBLEM } from '../settings/profile-form.js';
import {
  goBack,
  IMPORT_FLOW_KIND,
  IMPORT_START,
  type ImportFlow,
  type MappingStep,
} from './import-flow.js';
import {
  changeMapping,
  finishMapping,
  newProfileOf,
  startMapping,
  type MappingBudget,
} from './mapping-step.js';

const model = importBudget();
const NEW = { id: 'own-1', name: 'My credit union' };
const NO_HEADER_CSV = '2026-12-01,Cafe,-4.50\n2026-12-02,Shop,-12.00\n';
const ANSWERS = {
  dateColumn: 'Posting',
  dateFormat: DATE_FORMAT.isoDate,
  descriptionColumns: ['Details'],
  amountColumn: 'Value',
};
const BUDGET: MappingBudget = {
  isNameTaken: () => false,
  accountFor: () => null,
  stage: (file, into) =>
    stageForAccount(model, file.contents, into, {
      importedOn: localDate('2026-12-31'),
      lockedMonths: [],
      thresholds: DEFAULT_SUSPICIOUS_THRESHOLDS,
      seams: NULL_SEAMS,
    }),
};

/**
 * @param text - The file's text.
 * @returns The step that asks what its columns are.
 */
function mappingOf(text: string): MappingStep {
  const table = readTableToMatch(asciiBytes(text));
  const file = { path: '/data/bank.csv', name: 'bank.csv' };
  const flow = !table.ok
    ? IMPORT_START
    : startMapping(
        { kind: IMPORT_FLOW_KIND.reading, file },
        { name: file.name, hash: 'f'.repeat(64), table: table.value },
        NEW,
      );
  if (flow.kind !== IMPORT_FLOW_KIND.mapping) {
    throw new Error('The file should ask for its columns');
  }
  return flow;
}

const asked = mappingOf(unmatchedCsv);

/**
 * @param step - The step.
 * @returns It with every column answered.
 */
function answered(step: MappingStep): ImportFlow {
  return changeMapping(step, ANSWERS);
}

describe('startMapping', () => {
  describe('aFileThatNamesItsColumns', () => {
    it('startsWithThemAndTheSuggestedName', () => {
      expect(asked.form).toMatchObject({
        name: NEW.name,
        hasHeaderRow: true,
        columnNames: 'Posting,Details,Value',
        dateColumn: '',
      });
    });
  });

  describe('aFileThatDoesNot', () => {
    it('namesThemByPlace', () => {
      expect(mappingOf(NO_HEADER_CSV).form).toMatchObject({
        hasHeaderRow: false,
        columnNames: 'Column 1,Column 2,Column 3',
      });
    });
  });

  describe('noFileBeingRead', () => {
    it('changesNothing', () => {
      expect(startMapping(IMPORT_START, asked.file, NEW)).toBe(IMPORT_START);
    });
  });
});

describe('changeMapping', () => {
  describe('whetherTheFileNamesItsColumns', () => {
    it('listsTheOtherColumnsAndAsksAgainWhichIsWhich', () => {
      const amounts = { amountKind: AMOUNT_KIND.debitCredit };
      const changed = changeMapping(changeMapping(answered(asked), amounts), {
        hasHeaderRow: false,
      });
      expect(changed).toMatchObject({
        form: {
          ...{ name: NEW.name, ...amounts },
          columnNames: 'Column 1,Column 2,Column 3',
          ...{ dateColumn: '', descriptionColumns: [], amountColumn: '' },
        },
      });
    });
  });

  describe('outsideTheStep', () => {
    it('changesNothing', () => {
      expect(changeMapping(IMPORT_START, ANSWERS)).toBe(IMPORT_START);
    });
  });
});

describe('finishMapping', () => {
  describe('everyColumnAnswered', () => {
    it('readsTheFileWithANewFormatAndGoesBackToTheAnswers', () => {
      const step = answered(asked);
      const flow = finishMapping(step, BUDGET);
      expect(flow).toMatchObject({ kind: IMPORT_FLOW_KIND.preview, accountId: null });
      expect(newProfileOf(flow)).toMatchObject(NEW);
      expect(goBack(flow)).toEqual(step);
      expect(goBack(goBack(flow))).toBe(IMPORT_START);
    });
  });

  describe('columnsNotChosen', () => {
    it('staysWithWhatToCorrect', () => {
      expect(finishMapping(asked, BUDGET)).toMatchObject({
        kind: IMPORT_FLOW_KIND.mapping,
        problems: {
          dateColumn: PROFILE_PROBLEM.chooseColumn,
          amountColumn: PROFILE_PROBLEM.chooseColumn,
        },
      });
    });
  });

  describe('aNameAnotherFormatHas', () => {
    it('staysWithThatProblem', () => {
      const flow = finishMapping(answered(asked), { ...BUDGET, isNameTaken: () => true });
      expect(flow).toMatchObject({ problems: { name: PROFILE_PROBLEM.nameTaken } });
      expect(newProfileOf(flow)).toBeNull();
    });
  });

  describe('datesInAnotherFormat', () => {
    it('staysWithTheRowThatCannotBeRead', () => {
      const wrong = changeMapping(answered(asked), { dateFormat: DATE_FORMAT.slashDayFirst });
      expect(finishMapping(wrong, BUDGET)).toMatchObject({
        kind: IMPORT_FLOW_KIND.mapping,
        problems: {},
        unreadable: { code: IMPORT_FAILURE_CODE.badDate, row: 2, column: 'Posting' },
      });
    });
  });

  describe('outsideTheStep', () => {
    it('changesNothing', () => {
      expect(finishMapping(IMPORT_START, BUDGET)).toBe(IMPORT_START);
    });
  });
});
