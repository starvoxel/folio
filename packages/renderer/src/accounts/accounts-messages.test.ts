// ------------------------------
// accounts-messages.test.ts
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { FAILURE } from '@folio/core';
import { describe, expect, it } from 'vitest';

import { commandFailureText } from './accounts-messages.js';

const held = { code: FAILURE.accountHeld, modules: ['garden'] };
const TEXT = 'This account has plots.';

describe('commandFailureText', () => {
  describe('anAccountAModuleHolds', () => {
    it('isTheModulesOwnWording', () => {
      expect(commandFailureText(held, new Map([['garden', TEXT]]))).toBe(TEXT);
    });
  });

  describe('anAccountAModuleWithoutWordingHolds', () => {
    it('isTheTextOfAnyAccountStillInUse', () => {
      const referenced = { code: FAILURE.referencedByModule, modules: [] };
      expect(commandFailureText(held, new Map())).toBe(commandFailureText(referenced, new Map()));
    });
  });
});
