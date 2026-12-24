// ------------------------------
// settings-page.tsx
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Settings page: every registered section, in order (H1.9). */

import type { ReactElement } from 'react';

import { useAppServices } from '../app/app-services.js';
import { PAGES } from '../app/pages.js';
import { testIds } from '../app/test-ids.js';
import { useOpenBudget } from '../app/use-open-budget.js';
import { SETTINGS_SECTIONS } from '../settings/settings-registry.js';
import { SETTINGS_HOME, type SettingsSection } from '../settings/settings-section.js';
import { Page } from '../ui/fluent/index.js';

/**
 * The Settings page. The sections kept in the budget show while one is open that uses them.
 * @returns The page element.
 */
export function SettingsPage(): ReactElement {
  const { ids } = useAppServices();
  const open = useOpenBudget();
  const render = (section: SettingsSection): ReactElement | null => {
    if (section.home === SETTINGS_HOME.machine) {
      const MachineSection = section.component;
      return <MachineSection key={section.id} />;
    }
    const BudgetSection = section.component;
    return open?.state.model.settings.enabledModules.includes(section.module) === true ? (
      <BudgetSection
        key={section.id}
        model={open.state.model}
        ids={ids}
        onCommand={(command) => {
          const result = open.document.dispatch(command);
          return result.ok ? null : result.error;
        }}
      />
    ) : null;
  };
  return (
    <Page title={PAGES.settings.title} testId={testIds.page('settings')}>
      {SETTINGS_SECTIONS.map(render)}
    </Page>
  );
}
