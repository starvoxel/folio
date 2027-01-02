// ------------------------------
// pending-days-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The pending settings: how far apart to match, how long to wait for one to post, and whether and
 * when an import removes one its file no longer has (I1.24).
 */

import { useState, type ReactElement } from 'react';

import {
  DEFAULT_PENDING_CLEAR_DAYS,
  DEFAULT_PENDING_DAYS,
  isPendingDays,
  PREFERENCE_COMMAND,
} from '@folio/core';

import { householdIds } from '../test-ids.js';
import type { BudgetSectionProps } from '../../../settings/settings-section.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ErrorBanner,
  FieldGrid,
  SecondaryText,
  SwitchField,
  TextField,
} from '../../../ui/fluent/index.js';
import { PENDING_DAYS_TEXT, settingsRefusalText } from './settings-messages.js';

/** The fields that count whatever the switch says, by the setting each one changes. */
const ALWAYS_USED = [
  {
    name: 'matchDays',
    label: PENDING_DAYS_TEXT.match,
    testId: householdIds.settings.pending.match,
  },
  { name: 'waitDays', label: PENDING_DAYS_TEXT.wait, testId: householdIds.settings.pending.wait },
] as const;

/** The field that counts only while clearing is on. */
const CLEARING = {
  name: 'clearDays',
  label: PENDING_DAYS_TEXT.clear,
  testId: householdIds.settings.pending.clear,
} as const;

type PendingField = (typeof ALWAYS_USED)[number] | typeof CLEARING;
type FieldName = PendingField['name'];

/** What the form saves. Clearing that is off has no days. */
interface Days {
  readonly matchDays: number;
  readonly waitDays: number;
  readonly clearDays: number | null;
}

/**
 * @param text - What was typed.
 * @returns The number it says, or not a number when it says nothing.
 */
function readDays(text: string): number {
  return text.trim() === '' ? Number.NaN : Number(text);
}

/**
 * The form of the settings. Only what was typed is kept here, so a change made elsewhere shows.
 * @param props - The open budget and its command handler.
 * @returns The card element.
 */
export function PendingDaysSection(props: BudgetSectionProps): ReactElement {
  const ids = householdIds.settings.pending;
  const { householdPreferences: preferences } = props.model;
  const [typed, setTyped] = useState<Partial<Record<FieldName, string>>>({});
  const [chosen, setChosen] = useState<boolean | null>(null);
  const [isChecked, setIsChecked] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState<Days | null>(null);
  const stored: Days = {
    matchDays: preferences.pendingMatchDays,
    waitDays: preferences.pendingWaitDays,
    clearDays: preferences.pendingClearDays,
  };
  const isClearing = chosen ?? stored.clearDays !== null;
  const textOf = (name: FieldName): string =>
    typed[name] ?? String(stored[name] ?? DEFAULT_PENDING_CLEAR_DAYS);
  const apply = (days: Days): void => {
    const refused = props.onCommand({ kind: PREFERENCE_COMMAND.setPendingDays, ...days });
    setFailure(refused === null ? null : settingsRefusalText(refused));
    setSaved(refused === null ? days : null);
    if (refused === null) {
      setTyped({});
      setChosen(null);
      setIsChecked(false);
    }
  };
  const save = (): void => {
    const days: Days = {
      matchDays: readDays(textOf('matchDays')),
      waitDays: readDays(textOf('waitDays')),
      clearDays: isClearing ? readDays(textOf('clearDays')) : null,
    };
    if ([days.matchDays, days.waitDays, days.clearDays ?? 0].every(isPendingDays)) {
      apply(days);
    } else {
      setIsChecked(true);
      setSaved(null);
    }
  };
  const fieldOf = ({ name, label, testId }: PendingField): ReactElement => {
    const isUsed = name !== CLEARING.name || isClearing;
    const isWrong = isChecked && isUsed && !isPendingDays(readDays(textOf(name)));
    return (
      <TextField
        key={name}
        label={label}
        value={textOf(name)}
        inputMode="decimal"
        width="short"
        disabled={!isUsed}
        onChange={(text) => {
          setTyped((before) => ({ ...before, [name]: text }));
          setSaved(null);
        }}
        onEnter={save}
        error={isWrong ? PENDING_DAYS_TEXT.problem : undefined}
        testId={testId}
      />
    );
  };
  return (
    <Card title={PENDING_DAYS_TEXT.title}>
      <SecondaryText>{PENDING_DAYS_TEXT.note}</SecondaryText>
      {failure !== null && <ErrorBanner message={failure} testId={ids.error} />}
      <FieldGrid>{ALWAYS_USED.map(fieldOf)}</FieldGrid>
      <SwitchField
        label={PENDING_DAYS_TEXT.clearing}
        checked={isClearing}
        onChange={(checked) => {
          setChosen(checked);
          setSaved(null);
        }}
        testId={ids.clearing}
      />
      <FieldGrid>{fieldOf(CLEARING)}</FieldGrid>
      <ButtonRow>
        <ActionButton label={PENDING_DAYS_TEXT.save} kind="save" onClick={save} testId={ids.save} />
        <ActionButton
          label={PENDING_DAYS_TEXT.reset}
          icon="reset"
          onClick={() => {
            apply({
              matchDays: DEFAULT_PENDING_DAYS,
              waitDays: DEFAULT_PENDING_DAYS,
              clearDays: DEFAULT_PENDING_CLEAR_DAYS,
            });
          }}
          testId={ids.reset}
        />
      </ButtonRow>
      {/* Always there, so a screen reader announces the text. An undo makes it untrue. */}
      <div role="status" data-testid={ids.saved}>
        {saved?.matchDays === stored.matchDays &&
          saved.waitDays === stored.waitDays &&
          saved.clearDays === stored.clearDays && (
            <SecondaryText>{PENDING_DAYS_TEXT.saved}</SecondaryText>
          )}
      </div>
    </Card>
  );
}
