// ------------------------------
// thresholds-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The suspicious-check limits in Settings, with their defaults to go back to (I1.24). */

import { useState, type ReactElement } from 'react';

import {
  DEFAULT_SUSPICIOUS_THRESHOLDS,
  PREFERENCE_COMMAND,
  type SuspiciousThresholds,
  type ThresholdName,
} from '@folio/core';

import { testIds } from '../../../app/test-ids.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ErrorBanner,
  FieldGrid,
  FieldGroup,
  SecondaryText,
  TextField,
} from '../../../ui/fluent/index.js';
import {
  settingsRefusalText,
  THRESHOLD_LABEL,
  THRESHOLD_PROBLEM,
  THRESHOLD_TEXT,
} from './settings-messages.js';
import type { BudgetSectionProps } from '../../../settings/settings-section.js';
import { readThresholdFields, thresholdFields, type ThresholdFields } from './threshold-form.js';

const GROUPS: readonly { readonly title: string; readonly names: readonly ThresholdName[] }[] = [
  { title: THRESHOLD_TEXT.newMerchant, names: ['largeAmount', 'largeMultiple'] },
  { title: THRESHOLD_TEXT.repeated, names: ['repeatCount', 'repeatWindowDays'] },
  { title: THRESHOLD_TEXT.aboveNorm, names: ['normMultiple', 'normMinRows'] },
  { title: THRESHOLD_TEXT.foreign, names: ['homeCurrency'] },
];

/**
 * The form of the limits. Only what was typed is kept here, so a change made elsewhere, such as an
 * undo, shows in every other field.
 * @param props - The open budget and its command handler.
 * @returns The card element.
 */
export function ThresholdsSection(props: BudgetSectionProps): ReactElement {
  const ids = testIds.settings.thresholds;
  const [typed, setTyped] = useState<Partial<ThresholdFields>>({});
  const [problems, setProblems] = useState<readonly ThresholdName[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState<SuspiciousThresholds | null>(null);
  const { suspiciousThresholds } = props.model.householdPreferences;
  const fields: ThresholdFields = { ...thresholdFields(suspiciousThresholds), ...typed };

  const apply = (thresholds: SuspiciousThresholds): void => {
    const refused = props.onCommand({
      kind: PREFERENCE_COMMAND.setSuspiciousThresholds,
      thresholds,
    });
    setFailure(refused === null ? null : settingsRefusalText(refused));
    setSaved(refused === null ? thresholds : null);
    if (refused === null) {
      setTyped({});
      setProblems([]);
    }
  };
  const save = (): void => {
    const read = readThresholdFields(fields);
    if (read.ok) {
      apply(read.value);
    } else {
      setProblems(read.error);
      setSaved(null);
    }
  };

  return (
    <Card title={THRESHOLD_TEXT.title}>
      <SecondaryText>{THRESHOLD_TEXT.note}</SecondaryText>
      {failure !== null && <ErrorBanner message={failure} testId={ids.error} />}
      {GROUPS.map(({ title, names }) => (
        <FieldGroup key={title} label={title}>
          <FieldGrid>
            {names.map((name) => (
              <TextField
                key={name}
                label={THRESHOLD_LABEL[name]}
                value={fields[name]}
                inputMode={name === 'homeCurrency' ? 'text' : 'decimal'}
                width="short"
                onChange={(text) => {
                  setTyped((before) => ({ ...before, [name]: text }));
                  setSaved(null);
                }}
                onEnter={save}
                error={problems.includes(name) ? THRESHOLD_PROBLEM[name] : undefined}
                testId={ids.field(name)}
              />
            ))}
          </FieldGrid>
        </FieldGroup>
      ))}
      <ButtonRow>
        <ActionButton label={THRESHOLD_TEXT.save} kind="save" onClick={save} testId={ids.save} />
        <ActionButton
          label={THRESHOLD_TEXT.reset}
          icon="reset"
          onClick={() => {
            apply(DEFAULT_SUSPICIOUS_THRESHOLDS);
          }}
          testId={ids.reset}
        />
      </ButtonRow>
      {/* Always there, so a screen reader announces the text. An undo makes it untrue. */}
      <div role="status" data-testid={ids.saved}>
        {saved === suspiciousThresholds && <SecondaryText>{THRESHOLD_TEXT.saved}</SecondaryText>}
      </div>
    </Card>
  );
}
