// ------------------------------
// account-fields.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The household module's fields in the account form: the provider and the analysis choice (S1.4). */

import type { ReactElement } from 'react';

import type { HouseholdAccountInput } from '@folio/core';

import type { AccountFieldsProps } from '../../module-host/ui-module-host.js';
import type { AccountInput } from '../../setup/setup-draft.js';
import { ChoiceGroup, TextField } from '../../ui/fluent/index.js';
import { HOUSEHOLD_TEXT } from './messages.js';

const ANALYSIS_CHOICE = { unset: 'unset', yes: 'yes', no: 'no' } as const;
type AnalysisChoice = (typeof ANALYSIS_CHOICE)[keyof typeof ANALYSIS_CHOICE];
const ANALYSIS_VALUE: Readonly<Record<AnalysisChoice, Partial<HouseholdAccountInput>>> = {
  unset: {},
  yes: { includeInAnalysis: true },
  no: { includeInAnalysis: false },
};
const ANALYSIS_LABEL: Readonly<Record<AnalysisChoice, string>> = {
  unset: HOUSEHOLD_TEXT.analysisNotChosen,
  yes: HOUSEHOLD_TEXT.analysisYes,
  no: HOUSEHOLD_TEXT.analysisNo,
};

/**
 * @param value - An account's analysis setting.
 * @returns The choice the form shows for it.
 */
function analysisChoiceOf(value: boolean | undefined): AnalysisChoice {
  if (value === undefined) {
    return ANALYSIS_CHOICE.unset;
  }
  return value ? ANALYSIS_CHOICE.yes : ANALYSIS_CHOICE.no;
}

/**
 * The provider field, beside the account's name.
 * @param props - What was typed and the handlers.
 * @returns The field.
 */
export function ProviderField(props: AccountFieldsProps): ReactElement {
  const { input } = props;
  return (
    <TextField
      label={HOUSEHOLD_TEXT.accountProvider}
      value={input.household?.provider ?? ''}
      onChange={(provider) => {
        props.onChange({ ...input, household: { ...input.household, provider } });
      }}
      onEnter={props.onEnter}
      testId={props.testIds.provider}
    />
  );
}

/**
 * Whether an account of type Other counts in spending analysis, which has no default.
 * @param props - What was typed and the handlers.
 * @returns The choice, or nothing for the other types.
 */
export function AnalysisField(props: AccountFieldsProps): ReactElement | null {
  const { input, testIds } = props;
  if (input.type !== 'other') {
    return null;
  }
  return (
    <ChoiceGroup
      label={HOUSEHOLD_TEXT.accountAnalysis}
      choices={Object.values(ANALYSIS_CHOICE).map((value) => ({
        value,
        label: ANALYSIS_LABEL[value],
        testId: testIds.analysisOption(value),
      }))}
      value={analysisChoiceOf(input.household?.includeInAnalysis)}
      onChange={(choice) => {
        const provider = input.household?.provider ?? '';
        props.onChange({ ...input, household: { provider, ...ANALYSIS_VALUE[choice] } });
      }}
      error={props.error}
      testId={testIds.analysis}
    />
  );
}

/**
 * @param input - What was typed.
 * @returns What to tell the person when an account of type Other has no choice (S1.4).
 */
export function analysisProblem(input: AccountInput): string | null {
  return input.type === 'other' && input.household?.includeInAnalysis === undefined
    ? HOUSEHOLD_TEXT.analysisMissing
    : null;
}
