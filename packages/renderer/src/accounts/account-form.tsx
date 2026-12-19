// ------------------------------
// account-form.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The add-account form, shared by the setup dialog's accounts step and the Accounts page. */

import { useState, type ReactElement } from 'react';

import { ACCOUNT_TYPES, type IdSource } from '@folio/core';

import type { AccountFormIds } from '../app/test-ids.js';
import {
  ActionButton,
  ButtonRow,
  ChoiceGroup,
  FieldGrid,
  SelectField,
  TextField,
} from '../ui/fluent/index.js';
import {
  ACCOUNT_INPUT_FAILURE,
  accountFromInput,
  type AccountInputFailure,
  type DraftAccount,
} from '../setup/setup-draft.js';
import { ACCOUNT_FAILURE_TEXT, ACCOUNT_TYPE_LABEL, SETUP_TEXT } from '../setup/setup-messages.js';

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

type AccountField = 'name' | 'balance' | 'analysis';

/** The field whose input each refusal is about, so its message shows under that field. */
const FAILURE_FIELD: Readonly<Record<AccountInputFailure, AccountField>> = {
  [ACCOUNT_INPUT_FAILURE.nameEmpty]: 'name',
  [ACCOUNT_INPUT_FAILURE.balanceInvalid]: 'balance',
  [ACCOUNT_INPUT_FAILURE.choiceRequired]: 'analysis',
};

/** Properties of `AccountForm`. */
export interface AccountFormProps {
  /** Whether the budget has Household on, which asks an Other account's analysis choice. */
  readonly household: boolean;
  readonly ids: IdSource;
  readonly testIds: AccountFormIds;
  /** Takes an account that passed the checks; returns false to keep what was typed. */
  readonly onAdd: (account: DraftAccount) => boolean;
  /** Shows a Cancel button beside Add when given. */
  readonly onCancel?: () => void;
  /** Put focus on the name field when the form appears. */
  readonly autoFocus?: boolean;
}

/**
 * The fields of a new account and its Add button. A refusal shows under the field it is about,
 * and the fields clear once the account is taken.
 * @param props - The module choice, the id source, the test ids and the handlers.
 * @returns The form's fields and buttons.
 */
export function AccountForm(props: AccountFormProps): ReactElement {
  const ids = props.testIds;
  const [name, setNameText] = useState('');
  const [provider, setProvider] = useState('');
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]>('chequing');
  const [balance, setBalance] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisChoice>(ANALYSIS_CHOICE.unset);
  const [failure, setFailure] = useState<AccountInputFailure | null>(null);
  const errorFor = (field: AccountField): string | undefined =>
    failure !== null && FAILURE_FIELD[failure] === field
      ? ACCOUNT_FAILURE_TEXT[failure]
      : undefined;

  const add = (): void => {
    const account = accountFromInput(
      { name, type, provider, balanceText: balance, includeInAnalysis: ANALYSIS_VALUE[analysis] },
      props.household,
      props.ids,
    );
    if (!account.ok) {
      setFailure(account.error);
      return;
    }
    setFailure(null);
    if (props.onAdd(account.value)) {
      setNameText('');
      setProvider('');
      setBalance('');
      setAnalysis(ANALYSIS_CHOICE.unset);
    }
  };

  return (
    <>
      <FieldGrid>
        <TextField
          label={SETUP_TEXT.accountName}
          value={name}
          onChange={setNameText}
          onEnter={add}
          error={errorFor('name')}
          testId={ids.name}
          autoFocus={props.autoFocus ?? false}
        />
        <TextField
          label={SETUP_TEXT.accountProvider}
          value={provider}
          onChange={setProvider}
          onEnter={add}
          testId={ids.provider}
        />
        <SelectField
          label={SETUP_TEXT.accountType}
          options={ACCOUNT_TYPES.map((value) => ({ value, label: ACCOUNT_TYPE_LABEL[value] }))}
          value={type}
          onChange={setType}
          testId={ids.type}
        />
        <TextField
          label={SETUP_TEXT.accountBalance}
          hint={SETUP_TEXT.accountBalanceHint}
          value={balance}
          inputMode="decimal"
          onChange={setBalance}
          onEnter={add}
          error={errorFor('balance')}
          testId={ids.balance}
        />
      </FieldGrid>
      {type === 'other' && (
        <ChoiceGroup
          label={SETUP_TEXT.accountAnalysis}
          choices={Object.values(ANALYSIS_CHOICE).map((value) => ({
            value,
            label: ANALYSIS_LABEL[value],
            testId: ids.analysisOption(value),
          }))}
          value={analysis}
          onChange={setAnalysis}
          error={errorFor('analysis')}
          testId={ids.analysis}
        />
      )}
      <ButtonRow>
        <ActionButton label={SETUP_TEXT.add} kind="add" testId={ids.add} onClick={add} />
        {props.onCancel !== undefined && (
          <ActionButton
            label={SETUP_TEXT.cancel}
            kind="cancel"
            testId={ids.cancel}
            onClick={props.onCancel}
          />
        )}
      </ButtonRow>
    </>
  );
}
