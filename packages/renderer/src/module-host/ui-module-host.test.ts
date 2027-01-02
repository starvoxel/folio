// ------------------------------
// ui-module-host.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { id, yearMonth } from '@folio/core';

import {
  accountCommands,
  draftToCommands,
  initialDraft,
  SETUP_STEP_ID,
  setModule,
  stepsOf,
  type DraftAccount,
} from '../setup/setup-draft.js';
import { onlyModules, startUiModules, type UiModule } from './ui-module-host.js';

const ORCHARD = 'orchard';
const COMMAND = { kind: 'enableModule', module: ORCHARD } as const;
const orchard: UiModule = {
  name: ORCHARD,
  label: 'Orchard',
  register: (host) => {
    host.addSetupScreen({
      id: 'trees',
      title: 'Add your trees',
      after: SETUP_STEP_ID.basics,
      isRecorded: false,
      areRequirementsMet: () => true,
      component: () => null,
      commandsOf: () => [COMMAND],
    });
    host.joinAccounts({
      Fields: () => null,
      Choices: () => null,
      problemOf: () => null,
      settledOf: () => ({}),
      noteOf: () => null,
      inputOf: () => ({ household: { provider: ORCHARD } }),
    });
  },
};
const registry = startUiModules([orchard]);
const draft = initialDraft(yearMonth('2026-12'), registry);
const account: DraftAccount = {
  id: id<'Account'>('aaaaaaaa-0000-4000-8000-000000000001'),
  name: 'Everyday',
  type: 'chequing',
  startingBalance: null,
};

describe('startUiModules', () => {
  describe('aModuleThatIsOn', () => {
    it('isOfferedAndAddsItsScreenCommandsAndAccountSettings', () => {
      expect(registry.offered).toEqual([{ name: ORCHARD, label: 'Orchard' }]);
      expect(stepsOf(draft, registry)).toEqual(['basics', 'trees', 'accounts']);
      expect(draftToCommands(draft, registry)).toEqual([COMMAND]);
      expect(accountCommands(account, registry)[0]).toMatchObject({
        household: { provider: ORCHARD },
      });
    });
  });

  describe('aModuleThatIsOff', () => {
    it('addsNoScreenCommandOrAccountSettings', () => {
      const without = setModule(draft, ORCHARD, false);
      expect(stepsOf(without, registry)).not.toContain('trees');
      expect(draftToCommands(without, registry)).toEqual([]);
      expect(accountCommands(account, onlyModules(registry, []))[0]).not.toHaveProperty(
        'household',
      );
    });
  });

  describe('aScreenIdSettingsSectionOrPageRegisteredTwice', () => {
    it('isRefused', () => {
      const page: UiModule = {
        ...orchard,
        register: (host) => {
          host.addPage({ id: 'rules', title: 'Pruning', icon: 'rules' });
        },
      };
      expect(() => startUiModules([orchard, { ...orchard, name: 'grove' }])).toThrow(RangeError);
      expect(() => startUiModules([page, page])).toThrow(RangeError);
      const command: UiModule = {
        ...orchard,
        register: (host) => {
          host.addMenuCommand({
            id: 'prune',
            label: 'Prune',
            icon: 'undo',
            run: (state) => state,
            testId: 'prune',
          });
        },
      };
      expect(() => startUiModules([command, command])).toThrow(RangeError);
      const section: UiModule = {
        ...orchard,
        register: (host) => {
          host.addSettingsSection({ id: 'soil', component: () => createElement('p') });
          host.addSettingsSection({ id: 'soil', component: () => createElement('p') });
        },
      };
      expect(() => startUiModules([section])).toThrow(RangeError);
    });
  });
});
