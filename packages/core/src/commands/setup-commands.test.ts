// ------------------------------
// setup-commands.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { createBudget } from '../budget/create-budget.js';
import { fixedClock } from '../domain/clock.js';
import { localDate } from '../domain/local-date.js';
import { SHIPPED_REGISTRY } from '../startup.js';
import { applyCommand } from './apply-command.js';
import { applyChangeSet, invertChangeSet } from './change-set.js';
import { COMMAND_KIND } from './command-kind.js';
import type { CommandContext } from './command.js';
import { FAILURE } from './failure.js';

const context: CommandContext = {
  lockedMonths: [],
  carriedModules: {},
  registry: SHIPPED_REGISTRY,
};
const empty = createBudget('Household 2027', fixedClock(localDate('2026-11-27')), SHIPPED_REGISTRY);

describe('completeSetupStep', () => {
  describe('defaultState', () => {
    it('recordsTheStepAsDone', () => {
      const result = applyCommand(
        empty,
        { kind: COMMAND_KIND.completeSetupStep, step: 'accounts' },
        context,
      );
      expect(result.ok && result.value.model.settings.setup.completedSteps).toEqual(['accounts']);
    });
  });

  describe('twoStepsInOrder', () => {
    it('keepsTheOrderTheyWereDoneIn', () => {
      const first = applyCommand(
        empty,
        { kind: COMMAND_KIND.completeSetupStep, step: 'categories' },
        context,
      );
      const second = first.ok
        ? applyCommand(
            first.value.model,
            { kind: COMMAND_KIND.completeSetupStep, step: 'accounts' },
            context,
          )
        : first;
      expect(second.ok && second.value.model.settings.setup.completedSteps).toEqual([
        'categories',
        'accounts',
      ]);
    });
  });

  describe('aStepAlreadyDone', () => {
    it('isRefused', () => {
      const first = applyCommand(
        empty,
        { kind: COMMAND_KIND.completeSetupStep, step: 'accounts' },
        context,
      );
      const again = first.ok
        ? applyCommand(
            first.value.model,
            { kind: COMMAND_KIND.completeSetupStep, step: 'accounts' },
            context,
          )
        : first;
      expect(!again.ok && again.error.code).toBe(FAILURE.setupStepDone);
    });
  });

  describe('aStepWhoseNameAFileCouldNotHold', () => {
    it('isRefused', () => {
      const step = { kind: COMMAND_KIND.completeSetupStep, step: 'addTrees' };
      const result = applyCommand(empty, step, context);
      expect(!result.ok && result.error.code).toBe(FAILURE.setupStepNotAName);
    });
  });

  describe('itsChangeSetInverted', () => {
    it('restoresTheModel', () => {
      const result = applyCommand(
        empty,
        { kind: COMMAND_KIND.completeSetupStep, step: 'import' },
        context,
      );
      expect(
        result.ok &&
          applyChangeSet(
            result.value.model,
            invertChangeSet(result.value.changeSet),
            SHIPPED_REGISTRY,
          ),
      ).toEqual(empty);
    });
  });
});
