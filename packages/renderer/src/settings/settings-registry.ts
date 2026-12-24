// ------------------------------
// settings-registry.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The sections of the Settings page, in the order shown. A plan that adds settings adds its section
 * here, and the page itself does not change.
 */

import { MODULE } from '@folio/core';

import { AppearanceSection } from './appearance-section.js';
import { ProfilesSection } from './profiles-section.js';
import { ResetSection } from './reset-section.js';
import { SETTINGS_HOME, type SettingsSection } from './settings-section.js';
import { ThresholdsSection } from './thresholds-section.js';
import { TransferWindowSection } from './transfer-window-section.js';

/** Every section. */
export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  { id: 'appearance', home: SETTINGS_HOME.machine, component: AppearanceSection },
  {
    id: 'profiles',
    home: SETTINGS_HOME.budget,
    module: MODULE.household,
    component: ProfilesSection,
  },
  {
    id: 'thresholds',
    home: SETTINGS_HOME.budget,
    module: MODULE.household,
    component: ThresholdsSection,
  },
  {
    id: 'transfers',
    home: SETTINGS_HOME.budget,
    module: MODULE.household,
    component: TransferWindowSection,
  },
  { id: 'reset', home: SETTINGS_HOME.machine, component: ResetSection },
];
