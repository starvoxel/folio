// ------------------------------
// accounts-step.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The accounts setup screen: the accounts entered so far and a form to add another.
 */

import { useState, type ReactElement } from 'react';

import { ACCOUNT_TYPES, type IdSource } from '@folio/core';

import { testIds } from '../../app/test-ids.js';
import {
  ActionButton,
  ChoiceGroup,
  RemovableList,
  SecondaryText,
  SelectField,
  TextField,
} from '../../ui/fluent/index.js';
import { addDraftAccount, removeDraftAccount } from '../setup-draft.js';
import { ACCOUNT_FAILURE_TEXT, ACCOUNT_TYPE_LABEL, SETUP_TEXT } from '../setup-messages.js';
import type { StepProps } from './step-props.js';

const ANALYSIS_CHOICE = { unset: 'unset', yes: 'yes', no: 'no' } as const;
type AnalysisChoice = (typeof ANALYSIS_CHOICE)[keyof typeof ANALYSIS_CHOICE];
const ANALYSIS_VALUE: Readonly<Record<AnalysisChoice, boolean | null>> = {
  unset: null,
  yes: true,
  no: false,
};
const ANALYSIS_LABEL: Readonly<Record<AnalysisChoice, string>> = {
  unset: SETUP_TEXT.analysisNotChosen,
  yes: SETUP_TEXT.analysisYes,
  no: SETUP_TEXT.analysisNo,
};

/**
 * @param props - The draft, the id source and the handler.
 * @returns The accounts entered and a form to add another.
 */
export function AccountsStep(props: StepProps & { readonly ids: IdSource }): ReactElement {
  const { draft, onChange } = props;
  const [name, setNameText] = useState('');
  const [provider, setProvider] = useState('');
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]>('chequing');
  const [balance, setBalance] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisChoice>(ANALYSIS_CHOICE.unset);
  const [error, setError] = useState<string | undefined>(undefined);

  const add = (): void => {
    const added = addDraftAccount(
      draft,
      {
        name,
        type,
        provider,
        balanceText: balance,
        includeInAnalysis: ANALYSIS_VALUE[analysis],
      },
      props.ids,
    );
    if (!added.ok) {
      setError(ACCOUNT_FAILURE_TEXT[added.error]);
      return;
    }
    onChange(added.value);
    setError(undefined);
    setNameText('');
    setProvider('');
    setBalance('');
    setAnalysis(ANALYSIS_CHOICE.unset);
  };

  return (
    <>
      {draft.accounts.length === 0 ? (
        <SecondaryText>{SETUP_TEXT.accountsEmpty}</SecondaryText>
      ) : (
        <RemovableList
          label={SETUP_TEXT.accountsList}
          testId={testIds.setup.accounts}
          items={draft.accounts.map((account) => ({
            id: account.id,
            text: `${account.name} (${ACCOUNT_TYPE_LABEL[account.type]})`,
            removeLabel: SETUP_TEXT.removeNamed(account.name),
            removeTestId: testIds.setup.accountRemove(account.id),
            onRemove: () => {
              onChange(removeDraftAccount(draft, account.id));
            },
          }))}
        />
      )}
      <TextField
        label={SETUP_TEXT.accountName}
        value={name}
        onChange={setNameText}
        onEnter={add}
        error={error}
        testId={testIds.setup.accountName}
      />
      <TextField
        label={SETUP_TEXT.accountProvider}
        value={provider}
        onChange={setProvider}
        onEnter={add}
        testId={testIds.setup.accountProvider}
      />
      <SelectField
        label={SETUP_TEXT.accountType}
        options={ACCOUNT_TYPES.map((value) => ({ value, label: ACCOUNT_TYPE_LABEL[value] }))}
        value={type}
        onChange={setType}
        testId={testIds.setup.accountType}
      />
      <TextField
        label={SETUP_TEXT.accountBalance}
        hint={SETUP_TEXT.accountBalanceHint}
        value={balance}
        inputMode="decimal"
        onChange={setBalance}
        onEnter={add}
        testId={testIds.setup.accountBalance}
      />
      {type === 'other' && (
        <ChoiceGroup
          label={SETUP_TEXT.accountAnalysis}
          choices={(Object.keys(ANALYSIS_CHOICE) as AnalysisChoice[]).map((value) => ({
            value,
            label: ANALYSIS_LABEL[value],
            testId: testIds.setup.accountAnalysisOption(value),
          }))}
          value={analysis}
          onChange={setAnalysis}
          testId={testIds.setup.accountAnalysis}
        />
      )}
      <div>
        <ActionButton label={SETUP_TEXT.add} testId={testIds.setup.accountAdd} onClick={add} />
      </div>
    </>
  );
}
