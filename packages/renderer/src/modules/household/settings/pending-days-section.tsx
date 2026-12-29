// ------------------------------
// pending-days-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The two pending settings: how far apart to match, and how long to wait for one to post (I1.24). */

import { useState, type ReactElement } from 'react';

import { DEFAULT_PENDING_DAYS, isPendingDays, PREFERENCE_COMMAND } from '@folio/core';

import { testIds } from '../../../app/test-ids.js';
import type { BudgetSectionProps } from '../../../settings/settings-section.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ErrorBanner,
  FieldGrid,
  SecondaryText,
  TextField,
} from '../../../ui/fluent/index.js';
import { PENDING_DAYS_TEXT, settingsRefusalText } from './settings-messages.js';

/** The two fields, by the setting each one changes. */
const FIELDS = [
  { name: 'matchDays', label: PENDING_DAYS_TEXT.match, testId: testIds.settings.pending.match },
  { name: 'waitDays', label: PENDING_DAYS_TEXT.wait, testId: testIds.settings.pending.wait },
] as const;

type Days = Readonly<Record<(typeof FIELDS)[number]['name'], number>>;

/**
 * @param text - What was typed.
 * @returns The number it says, or not a number when it says nothing.
 */
function readDays(text: string): number {
  return text.trim() === '' ? Number.NaN : Number(text);
}

/**
 * The form of the two settings. Only what was typed is kept here, so a change made elsewhere shows.
 * @param props - The open budget and its command handler.
 * @returns The card element.
 */
export function PendingDaysSection(props: BudgetSectionProps): ReactElement {
  const ids = testIds.settings.pending;
  const { householdPreferences: preferences } = props.model;
  const [typed, setTyped] = useState<Partial<Record<keyof Days, string>>>({});
  const [isChecked, setIsChecked] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState<Days | null>(null);
  const stored: Days = {
    matchDays: preferences.pendingMatchDays,
    waitDays: preferences.pendingWaitDays,
  };
  const textOf = (name: keyof Days): string => typed[name] ?? String(stored[name]);
  const apply = (days: Days): void => {
    const refused = props.onCommand({ kind: PREFERENCE_COMMAND.setPendingDays, ...days });
    setFailure(refused === null ? null : settingsRefusalText(refused));
    setSaved(refused === null ? days : null);
    if (refused === null) {
      setTyped({});
      setIsChecked(false);
    }
  };
  const save = (): void => {
    const days: Days = {
      matchDays: readDays(textOf('matchDays')),
      waitDays: readDays(textOf('waitDays')),
    };
    if (isPendingDays(days.matchDays) && isPendingDays(days.waitDays)) {
      apply(days);
    } else {
      setIsChecked(true);
      setSaved(null);
    }
  };
  return (
    <Card title={PENDING_DAYS_TEXT.title}>
      <SecondaryText>{PENDING_DAYS_TEXT.note}</SecondaryText>
      {failure !== null && <ErrorBanner message={failure} testId={ids.error} />}
      <FieldGrid>
        {FIELDS.map(({ name, label, testId }) => (
          <TextField
            key={name}
            label={label}
            value={textOf(name)}
            inputMode="decimal"
            width="short"
            onChange={(text) => {
              setTyped((before) => ({ ...before, [name]: text }));
              setSaved(null);
            }}
            onEnter={save}
            error={
              isChecked && !isPendingDays(readDays(textOf(name)))
                ? PENDING_DAYS_TEXT.problem
                : undefined
            }
            testId={testId}
          />
        ))}
      </FieldGrid>
      <ButtonRow>
        <ActionButton label={PENDING_DAYS_TEXT.save} kind="save" onClick={save} testId={ids.save} />
        <ActionButton
          label={PENDING_DAYS_TEXT.reset}
          icon="reset"
          onClick={() => {
            apply({ matchDays: DEFAULT_PENDING_DAYS, waitDays: DEFAULT_PENDING_DAYS });
          }}
          testId={ids.reset}
        />
      </ButtonRow>
      {/* Always there, so a screen reader announces the text. An undo makes it untrue. */}
      <div role="status" data-testid={ids.saved}>
        {saved?.matchDays === stored.matchDays && saved.waitDays === stored.waitDays && (
          <SecondaryText>{PENDING_DAYS_TEXT.saved}</SecondaryText>
        )}
      </div>
    </Card>
  );
}
