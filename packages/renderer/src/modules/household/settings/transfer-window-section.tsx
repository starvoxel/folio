// ------------------------------
// transfer-window-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The transfer window in Settings: how many days apart the two sides of a transfer can be (T1.1). */

import { useState, type ReactElement } from 'react';

import { isTransferWindow, MAX_TRANSFER_WINDOW_DAYS, PREFERENCE_COMMAND } from '@folio/core';

import { testIds } from '../../../app/test-ids.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  SecondaryText,
  TextField,
} from '../../../ui/fluent/index.js';
import { settingsRefusalText, TRANSFER_WINDOW_TEXT } from './settings-messages.js';
import type { BudgetSectionProps } from '../../../settings/settings-section.js';

/**
 * The form of the window. Only what was typed is kept here, so a change made elsewhere shows.
 * @param props - The open budget and its command handler.
 * @returns The card element.
 */
export function TransferWindowSection(props: BudgetSectionProps): ReactElement {
  const ids = testIds.settings.transfers;
  const { transferWindowDays } = props.model.householdPreferences;
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [saved, setSaved] = useState<number | null>(null);
  const text = typed ?? String(transferWindowDays);
  const save = (): void => {
    const days = text.trim() === '' ? Number.NaN : Number(text);
    if (!isTransferWindow(days)) {
      setProblem(TRANSFER_WINDOW_TEXT.problem(MAX_TRANSFER_WINDOW_DAYS));
      setSaved(null);
      return;
    }
    const refused = props.onCommand({ kind: PREFERENCE_COMMAND.setTransferWindow, days });
    setProblem(refused === null ? undefined : settingsRefusalText(refused));
    setSaved(refused === null ? days : null);
    if (refused === null) {
      setTyped(null);
    }
  };
  return (
    <Card title={TRANSFER_WINDOW_TEXT.title}>
      <SecondaryText>{TRANSFER_WINDOW_TEXT.note}</SecondaryText>
      <TextField
        label={TRANSFER_WINDOW_TEXT.days}
        value={text}
        inputMode="decimal"
        width="short"
        onChange={(value) => {
          setTyped(value);
          setSaved(null);
        }}
        onEnter={save}
        error={problem}
        testId={ids.window}
      />
      <ButtonRow>
        <ActionButton
          label={TRANSFER_WINDOW_TEXT.save}
          kind="save"
          onClick={save}
          testId={ids.save}
        />
      </ButtonRow>
      {/* Always there, so a screen reader announces the text when it appears. */}
      <div role="status" data-testid={ids.saved}>
        {saved === transferWindowDays && (
          <SecondaryText>{TRANSFER_WINDOW_TEXT.saved}</SecondaryText>
        )}
      </div>
    </Card>
  );
}
