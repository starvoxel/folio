// ------------------------------
// import-step.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The setup dialog's import screen: makes the budget, then opens the import dialog over it (S1.8). */

import type { ReactElement } from 'react';

import { openImport } from '../../../app/app-state.js';
import { testIds } from '../../../app/test-ids.js';
import type { ModuleScreenProps } from '../../../setup/steps/step-props.js';
import { ActionButton, SecondaryText } from '../../../ui/fluent/index.js';
import { IMPORT_ENTRY_TEXT } from './import-messages.js';

/**
 * The import screen.
 * @param props - What a module's setup screen is given.
 * @returns The screen's content.
 */
export function ImportStep(props: ModuleScreenProps): ReactElement {
  return (
    <>
      <SecondaryText>{IMPORT_ENTRY_TEXT.setupNote}</SecondaryText>
      <div>
        <ActionButton
          label={IMPORT_ENTRY_TEXT.setupNow}
          icon="import"
          onClick={() => {
            props.onFinishThen((state) => openImport(state));
          }}
          disabled={props.busy}
          testId={testIds.setup.importNow}
        />
      </div>
    </>
  );
}
