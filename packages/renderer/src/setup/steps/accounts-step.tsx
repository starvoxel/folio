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
import { formatMoney } from '../../app/money-label.js';
import {
  ActionButton,
  ChoiceGroup,
  FieldGrid,
  FieldGroup,
  ItemTable,
  SecondaryText,
  SelectField,
  TextField,
  type ItemColumn,
} from '../../ui/fluent/index.js';
import {
  ACCOUNT_INPUT_FAILURE,
  addDraftAccount,
  removeDraftAccount,
  type AccountInputFailure,
} from '../setup-draft.js';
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

const COLUMNS: readonly ItemColumn[] = [
  { key: 'name', title: SETUP_TEXT.columnAccount },
  { key: 'type', title: SETUP_TEXT.columnType },
  { key: 'balance', title: SETUP_TEXT.columnBalance, align: 'end' },
];

type AccountField = 'name' | 'balance' | 'analysis';

/** The field whose input each refusal is about, so its message shows under that field. */
const FAILURE_FIELD: Readonly<Record<AccountInputFailure, AccountField>> = {
  [ACCOUNT_INPUT_FAILURE.nameEmpty]: 'name',
  [ACCOUNT_INPUT_FAILURE.balanceInvalid]: 'balance',
  [ACCOUNT_INPUT_FAILURE.choiceRequired]: 'analysis',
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
  const [failure, setFailure] = useState<AccountInputFailure | null>(null);
  const errorFor = (field: AccountField): string | undefined =>
    failure !== null && FAILURE_FIELD[failure] === field
      ? ACCOUNT_FAILURE_TEXT[failure]
      : undefined;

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
      setFailure(added.error);
      return;
    }
    onChange(added.value);
    setFailure(null);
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
        <ItemTable
          label={SETUP_TEXT.accountsList}
          columns={COLUMNS}
          removeColumnTitle={SETUP_TEXT.remove}
          testId={testIds.setup.accounts}
          rows={draft.accounts.map((account) => ({
            id: account.id,
            cells: {
              name: account.name,
              type: ACCOUNT_TYPE_LABEL[account.type],
              balance:
                account.startingBalance === null
                  ? SETUP_TEXT.balanceNotEntered
                  : formatMoney(account.startingBalance),
            },
            notes: account.provider === '' ? {} : { name: account.provider },
            removeLabel: SETUP_TEXT.removeNamed(account.name),
            removeTestId: testIds.setup.accountRemove(account.id),
            onRemove: () => {
              onChange(removeDraftAccount(draft, account.id));
            },
          }))}
        />
      )}
      <FieldGroup label={SETUP_TEXT.addAccountTitle}>
        <FieldGrid>
          <TextField
            label={SETUP_TEXT.accountName}
            value={name}
            onChange={setNameText}
            onEnter={add}
            error={errorFor('name')}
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
            error={errorFor('balance')}
            testId={testIds.setup.accountBalance}
          />
        </FieldGrid>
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
            error={errorFor('analysis')}
            testId={testIds.setup.accountAnalysis}
          />
        )}
        <div>
          <ActionButton label={SETUP_TEXT.add} testId={testIds.setup.accountAdd} onClick={add} />
        </div>
      </FieldGroup>
    </>
  );
}
