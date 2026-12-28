// ------------------------------
// appearance-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Appearance section of Settings: the theme choice (H1.9). */

import type { ReactElement } from 'react';

import { THEME_PREFERENCES } from '@folio/core';

import { useAppServices } from '../app/app-services.js';
import { testIds } from '../app/test-ids.js';
import { useAppState } from '../app/use-app-state.js';
import { Card, ChoiceGroup } from '../ui/fluent/index.js';
import { MACHINE_TEXT, THEME_LABEL } from './settings-messages.js';
import { useChooseTheme } from './use-choose-theme.js';

/**
 * The theme choice.
 * @returns The card element.
 */
export function AppearanceSection(): ReactElement {
  const { store } = useAppServices();
  const { themePreference } = useAppState(store);
  return (
    <Card title={MACHINE_TEXT.appearance}>
      <ChoiceGroup
        label={MACHINE_TEXT.theme}
        choices={THEME_PREFERENCES.map((theme) => ({
          value: theme,
          label: THEME_LABEL[theme],
          testId: testIds.settings.themeOption(theme),
        }))}
        value={themePreference}
        onChange={useChooseTheme()}
        testId={testIds.settings.theme}
      />
    </Card>
  );
}
