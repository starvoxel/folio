// ------------------------------
// settings-page.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The Settings page: the settings kept on this computer, and between them those of the modules that
 * are on in the open budget (H1.9).
 */

import type { ReactElement } from 'react';

import { useAppServices } from '../app/app-services.js';
import { PAGES } from '../app/pages.js';
import { testIds } from '../app/test-ids.js';
import { useOpenBudget } from '../app/use-open-budget.js';
import { AppearanceSection } from '../settings/appearance-section.js';
import { ResetSection } from '../settings/reset-section.js';
import { Page } from '../ui/fluent/index.js';
import { UI_REGISTRY } from '../ui-startup.js';

/**
 * The Settings page. A module's sections show while a budget is open that has the module on.
 * @returns The page element.
 */
export function SettingsPage(): ReactElement {
  const { ids } = useAppServices();
  const open = useOpenBudget();
  const enabled = open?.state.model.settings.enabledModules ?? [];
  return (
    <Page title={PAGES.settings.title} testId={testIds.page('settings')}>
      <AppearanceSection />
      {open !== null &&
        UI_REGISTRY.settingsSections
          .filter((section) => enabled.includes(section.module))
          .map((section) => (
            <section.component
              key={`${section.module}-${section.id}`}
              model={open.state.model}
              ids={ids}
              onCommand={(command) => {
                const result = open.document.dispatch(command);
                return result.ok ? null : result.error;
              }}
            />
          ))}
      <ResetSection />
    </Page>
  );
}
