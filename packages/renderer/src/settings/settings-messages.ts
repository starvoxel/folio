// ------------------------------
// settings-messages.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** Every text the app's own settings show. The modules hold the texts of theirs. */

import type { ThemePreference } from '@folio/core';

/** The names of the themes. */
export const THEME_LABEL: Readonly<Record<ThemePreference, string>> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
};

/** The texts of the settings kept on this computer. */
export const MACHINE_TEXT = {
  appearance: 'Appearance',
  theme: 'Theme',
  reset: 'Reset',
  resetNote: 'Put the settings on this computer back to their defaults.',
  resetSettings: 'Reset settings',
  confirmTitle: 'Reset settings?',
  confirmMessage: 'The theme goes back to following the system. Your budget file is not changed.',
  confirm: 'Reset',
  cancel: 'Cancel',
} as const;
