// ------------------------------
// module-host.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { describe, expect, it } from 'vitest';

import { createBudget } from '../budget/create-budget.js';
import { GLOBAL_SCOPE, PART_KIND, applyChangeSet, type ChangeSet } from '../commands/change-set.js';
import { auditEntryFor } from '../commands/audit.js';
import { fixedClock } from '../domain/clock.js';
import { localDate } from '../domain/local-date.js';
import { ok } from '../support/result.js';
import { closeItemsFor, partsOf, publishedFunction } from '../file/module-registry.js';
import { fixtureModule } from '../file/fixture-module.js';
import { HOUSEHOLD_CHANGE, HOUSEHOLD_CHANGES } from '../modules/household/changes.js';
import { HOUSEHOLD_PLANNERS } from '../modules/household/commands.js';
import { networthModule } from '../modules/networth/register.js';
import { yearMonth } from '../domain/local-date.js';
import { startModules, type CoreModule, type ModuleHost } from './module-host.js';

const clock = fixedClock(localDate('2026-12-24'));
const moduleThat = (register: (host: ModuleHost) => void): CoreModule => ({
  name: 'orchard',
  version: 1,
  register,
});

describe('startModules', () => {
  describe('aModuleThatRegistersItself', () => {
    it('isFoundEverywhereItAddedItselfWithNothingElseChanged', () => {
      const registry = startModules([networthModule, fixtureModule]);
      const model = createBudget('Home', clock, registry, undefined);
      expect(model.settings.enabledModules).toEqual(['networth', 'garden']);
      expect(partsOf(registry).map((spec) => spec.fileName)).toContain('garden/garden-plots.json');
      expect(closeItemsFor(registry.definitions, yearMonth('2026-12'), model)).toEqual([
        { code: 'waterPlots' },
      ]);
      expect(publishedFunction(registry.definitions, 'garden', 'plotCount')).toBeTypeOf('function');
    });
  });

  describe('twoRegistries', () => {
    it('shareNothing', () => {
      startModules([fixtureModule]);
      expect(startModules([networthModule]).definitions).toHaveLength(1);
    });
  });

  describe('aModuleThatRegistersTheSameThingTwice', () => {
    it.each<[string, (host: ModuleHost) => void]>([
      [
        'commands',
        (host) => {
          host.addPlanners(HOUSEHOLD_PLANNERS);
        },
      ],
      [
        'changes',
        (host) => {
          host.addChanges(HOUSEHOLD_CHANGES);
        },
      ],
      [
        'enabling',
        (host) => {
          host.whenEnabled(() => ok([]));
        },
      ],
      [
        'close',
        (host) => {
          host.joinClose({ items: () => [], freeze: () => null });
        },
      ],
    ])('isRefused', (_, register) => {
      const twice = moduleThat((host) => {
        register(host);
        register(host);
      });
      expect(() => startModules([moduleThat(register)])).not.toThrow();
      expect(() => startModules([twice])).toThrow(RangeError);
    });
  });

  describe('twoModulesWithTheSameChange', () => {
    it('areRefused', () => {
      const add = (host: ModuleHost): void => {
        host.addChanges(HOUSEHOLD_CHANGES);
      };
      const other = { ...moduleThat(add), name: 'grove' };
      expect(() => startModules([moduleThat(add), other])).toThrow(RangeError);
    });
  });

  describe('aChangeNoRegisteredModuleKnows', () => {
    it('throwsNamingOnlyItsKind', () => {
      const registry = startModules([networthModule]);
      const model = createBudget('Home', clock, registry, undefined);
      const changeSet: ChangeSet = {
        parts: [
          { kind: HOUSEHOLD_CHANGE.category, scope: GLOBAL_SCOPE, before: null, after: null },
        ],
        touchedMonths: [],
      };
      expect(() => applyChangeSet(model, changeSet, registry)).toThrow('category');
      expect(() => auditEntryFor('addAccount', changeSet, clock, registry)).toThrow('category');
    });
  });

  describe('theSharedCoresOwnKinds', () => {
    it('cannotBeTaken', () => {
      const changes = Object.fromEntries([[PART_KIND.account, HOUSEHOLD_CHANGES.category]]);
      const thief = moduleThat((host) => {
        host.addChanges(changes);
      });
      expect(() => startModules([thief])).toThrow(RangeError);
    });
  });
});
