// ------------------------------
// account-fields.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The household module's fields in the account form: the provider and the analysis choice (S1.4). */

import type { ReactElement } from 'react';

import { TRANSFER_TREATMENT, type HouseholdAccountInput } from '@folio/core';

import type { AccountFieldsProps } from '../../module-host/ui-module-host.js';
import type { AccountInput } from '../../setup/setup-draft.js';
import { ChoiceGroup, TextField } from '../../ui/fluent/index.js';
import { HOUSEHOLD_TEXT } from './messages.js';
import { accountFieldIds, type AccountFieldIds } from './test-ids.js';

const ANALYSIS_CHOICE = {
  unset: 'unset',
  yes: 'yes',
  savings: 'savings',
  spending: 'spending',
} as const;
type AnalysisChoice = (typeof ANALYSIS_CHOICE)[keyof typeof ANALYSIS_CHOICE];
const ANALYSIS_VALUE: Readonly<Record<AnalysisChoice, HouseholdAccountInput>> = {
  unset: {},
  yes: { includeInAnalysis: true },
  savings: { includeInAnalysis: false, transferTreatment: TRANSFER_TREATMENT.savings },
  spending: { includeInAnalysis: false, transferTreatment: TRANSFER_TREATMENT.spending },
};
const ANALYSIS_LABEL: Readonly<Record<AnalysisChoice, string>> = {
  unset: HOUSEHOLD_TEXT.analysisNotChosen,
  yes: HOUSEHOLD_TEXT.analysisYes,
  savings: HOUSEHOLD_TEXT.analysisSavings,
  spending: HOUSEHOLD_TEXT.analysisSpending,
};

/**
 * @param household - What was chosen so far.
 * @returns The choice the control shows for it.
 */
function analysisChoiceOf(household: HouseholdAccountInput | null | undefined): AnalysisChoice {
  if (household?.includeInAnalysis === undefined) {
    return ANALYSIS_CHOICE.unset;
  }
  if (household.includeInAnalysis) {
    return ANALYSIS_CHOICE.yes;
  }
  return household.transferTreatment === TRANSFER_TREATMENT.spending
    ? ANALYSIS_CHOICE.spending
    : ANALYSIS_CHOICE.savings;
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
      testId={accountFieldIds(props.fieldId).provider}
    />
  );
}

/** What the analysis control is given. */
export interface AnalysisChoicesProps {
  readonly household: HouseholdAccountInput | null | undefined;
  /** Receives the choice alone, without the provider. */
  readonly onChange: (chosen: HouseholdAccountInput) => void;
  readonly error: string | undefined;
  readonly testIds: Pick<AccountFieldIds, 'analysis' | 'analysisOption'>;
}

/**
 * Whether an account counts in spending analysis and, if not, how money moved into it counts.
 * @param props - The choice so far and the handler.
 * @returns The control.
 */
export function AnalysisChoices(props: AnalysisChoicesProps): ReactElement {
  return (
    <ChoiceGroup
      label={HOUSEHOLD_TEXT.accountAnalysis}
      choices={Object.values(ANALYSIS_CHOICE).map((value) => ({
        value,
        label: ANALYSIS_LABEL[value],
        testId: props.testIds.analysisOption(value),
      }))}
      value={analysisChoiceOf(props.household)}
      onChange={(choice) => {
        props.onChange(ANALYSIS_VALUE[choice]);
      }}
      error={props.error}
      testId={props.testIds.analysis}
    />
  );
}

/**
 * The analysis choice of an account of type Other, which has no default (S1.4).
 * @param props - What was typed and the handlers.
 * @returns The choice, or nothing for the other types.
 */
export function AnalysisField(props: AccountFieldsProps): ReactElement | null {
  const { input } = props;
  return input.type === 'other' ? (
    <AnalysisChoices
      household={input.household}
      onChange={(chosen) => {
        const provider = input.household?.provider ?? '';
        props.onChange({ ...input, household: { provider, ...chosen } });
      }}
      error={props.error}
      testIds={accountFieldIds(props.fieldId)}
    />
  ) : null;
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
