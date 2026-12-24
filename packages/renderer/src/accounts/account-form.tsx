// ------------------------------
// account-form.tsx
//
// Author: Starvoxel AI Agent - 2026-12-19
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The account form, shared by the setup dialog's accounts step and the Accounts page. */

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
  accountInputOf,
  type AccountInputFailure,
  type DraftAccount,
} from '../setup/setup-draft.js';
import { UI_REGISTRY } from '../ui-startup.js';
import { ACCOUNT_FAILURE_TEXT, ACCOUNT_TYPE_LABEL, SETUP_TEXT } from '../setup/setup-messages.js';

const ANALYSIS_CHOICE = { unset: 'unset', yes: 'yes', no: 'no' } as const;
type AnalysisChoice = (typeof ANALYSIS_CHOICE)[keyof typeof ANALYSIS_CHOICE];
const ANALYSIS_VALUE: Readonly<Record<AnalysisChoice, boolean | null>> = {
  unset: null,
  yes: true,
  no: false,
};
/**
 * @param value - An account's analysis setting.
 * @returns The choice the form shows for it.
 */
function analysisChoiceOf(value: boolean | null): AnalysisChoice {
  if (value === null) {
    return ANALYSIS_CHOICE.unset;
  }
  return value ? ANALYSIS_CHOICE.yes : ANALYSIS_CHOICE.no;
}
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
  /** The modules the budget has on; one may ask for a choice about the account. */
  readonly modules: readonly string[];
  readonly ids: IdSource;
  readonly testIds: AccountFormIds;
  /**
   * The account being edited: the fields start with its values, the button is Save, and the
   * account handed back keeps its id. Remount the form (a `key`) to switch accounts.
   */
  readonly editing?: DraftAccount;
  /** Takes an account that passed the checks; returns false to keep what was typed. */
  readonly onSubmit: (account: DraftAccount) => boolean;
  /** Shows a Cancel button beside Add or Save when given. */
  readonly onCancel?: () => void;
  /** Put focus on the name field when the form appears. */
  readonly autoFocus?: boolean;
}

/**
 * The fields of an account and its Add or Save button. A refusal shows under the field it is
 * about, and the fields clear once the account is taken.
 * @param props - The module choice, the id source, the test ids and the handlers.
 * @returns The form's fields and buttons.
 */
export function AccountForm(props: AccountFormProps): ReactElement {
  const ids = props.testIds;
  const { editing } = props;
  const start = editing === undefined ? null : accountInputOf(editing);
  const [name, setNameText] = useState(start?.name ?? '');
  const [provider, setProvider] = useState(start?.provider ?? '');
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]>(start?.type ?? 'chequing');
  const [balance, setBalance] = useState(start?.balanceText ?? '');
  const [analysis, setAnalysis] = useState<AnalysisChoice>(
    analysisChoiceOf(start?.includeInAnalysis ?? null),
  );
  const [failure, setFailure] = useState<AccountInputFailure | null>(null);
  const errorFor = (field: AccountField): string | undefined =>
    failure !== null && FAILURE_FIELD[failure] === field
      ? ACCOUNT_FAILURE_TEXT[failure]
      : undefined;

  const submit = (): void => {
    const account = accountFromInput(
      { name, type, provider, balanceText: balance, includeInAnalysis: ANALYSIS_VALUE[analysis] },
      UI_REGISTRY,
      props.modules,
      props.ids,
    );
    if (!account.ok) {
      setFailure(account.error);
      return;
    }
    setFailure(null);
    const taken = editing === undefined ? account.value : { ...account.value, id: editing.id };
    if (props.onSubmit(taken)) {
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
          onEnter={submit}
          error={errorFor('name')}
          testId={ids.name}
          autoFocus={props.autoFocus ?? false}
        />
        <TextField
          label={SETUP_TEXT.accountProvider}
          value={provider}
          onChange={setProvider}
          onEnter={submit}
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
          onEnter={submit}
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
        {editing === undefined ? (
          <ActionButton label={SETUP_TEXT.add} kind="add" testId={ids.add} onClick={submit} />
        ) : (
          <ActionButton label={SETUP_TEXT.save} kind="save" testId={ids.save} onClick={submit} />
        )}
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
