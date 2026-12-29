// ------------------------------
// reset-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Reset section of Settings, which asks before it puts this computer's settings back. */

import { useState, type ReactElement } from 'react';

import { testIds } from '../app/test-ids.js';
import { ActionButton, Card, ConfirmDialog, SecondaryText } from '../ui/fluent/index.js';
import { MACHINE_TEXT } from './settings-messages.js';
import { useChooseTheme } from './use-choose-theme.js';

/**
 * The reset button and its confirmation.
 * @returns The card element.
 */
export function ResetSection(): ReactElement {
  const chooseTheme = useChooseTheme();
  const [confirming, setConfirming] = useState(false);
  return (
    <Card title={MACHINE_TEXT.reset}>
      <SecondaryText>{MACHINE_TEXT.resetNote}</SecondaryText>
      <div>
        <ActionButton
          label={MACHINE_TEXT.resetSettings}
          icon="reset"
          testId={testIds.settings.reset}
          onClick={() => {
            setConfirming(true);
          }}
        />
      </div>
      <ConfirmDialog
        open={confirming}
        title={MACHINE_TEXT.confirmTitle}
        message={MACHINE_TEXT.confirmMessage}
        confirmLabel={MACHINE_TEXT.confirm}
        confirmIcon="reset"
        cancelLabel={MACHINE_TEXT.cancel}
        testId={testIds.dialog.resetSettings}
        onConfirm={() => {
          chooseTheme('system');
          setConfirming(false);
        }}
        onCancel={() => {
          setConfirming(false);
        }}
      />
    </Card>
  );
}
