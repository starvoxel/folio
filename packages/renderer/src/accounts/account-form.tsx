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
import { ActionButton, ButtonRow, FieldGrid, SelectField, TextField } from '../ui/fluent/index.js';
import {
  ACCOUNT_INPUT_FAILURE,
  accountFromInput,
  accountInputOf,
  type AccountInput,
  type AccountInputFailure,
  type DraftAccount,
  type ModuleAccountProblem,
} from '../setup/setup-draft.js';
import type { UiRegistry } from '../module-host/ui-module-host.js';
import { ACCOUNT_FAILURE_TEXT, ACCOUNT_TYPE_LABEL, SETUP_TEXT } from '../setup/setup-messages.js';

/** The field each of the form's own refusals is about, so its message shows under that field. */
const FAILURE_FIELD: Readonly<Record<AccountInputFailure, 'name' | 'balance'>> = {
  [ACCOUNT_INPUT_FAILURE.nameEmpty]: 'name',
  [ACCOUNT_INPUT_FAILURE.balanceInvalid]: 'balance',
};

const EMPTY_INPUT: AccountInput = { name: '', type: 'chequing', balanceText: '' };

/** Properties of `AccountForm`. */
export interface AccountFormProps {
  /** What the modules the budget has on ask about an account. */
  readonly modules: Pick<UiRegistry, 'accounts'>;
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
  /** Outlines Add in blue, where the form is a subsection of a view with its own main action. */
  readonly addNeedsAttention?: boolean;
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
  const [input, setInput] = useState<AccountInput>(
    editing === undefined ? EMPTY_INPUT : accountInputOf(editing),
  );
  const [failure, setFailure] = useState<AccountInputFailure | ModuleAccountProblem | null>(null);
  const errorFor = (field: 'name' | 'balance'): string | undefined =>
    typeof failure === 'string' && FAILURE_FIELD[failure] === field
      ? ACCOUNT_FAILURE_TEXT[failure]
      : undefined;
  const moduleFields = (slot: 'Fields' | 'Choices'): readonly ReactElement[] =>
    props.modules.accounts.map((settings) => {
      const ModuleSlot = settings[slot];
      const refused = typeof failure === 'object' && failure?.module === settings.module;
      return (
        <ModuleSlot
          key={settings.module}
          input={input}
          onChange={setInput}
          onEnter={submit}
          error={refused ? failure.message : undefined}
          fieldId={ids.moduleField}
        />
      );
    });

  const submit = (): void => {
    const account = accountFromInput(input, props.modules, props.ids);
    if (!account.ok) {
      setFailure(account.error);
      return;
    }
    setFailure(null);
    const taken = editing === undefined ? account.value : { ...account.value, id: editing.id };
    if (props.onSubmit(taken)) {
      setInput({ ...EMPTY_INPUT, type: input.type });
    }
  };

  return (
    <>
      <FieldGrid>
        <TextField
          label={SETUP_TEXT.accountName}
          value={input.name}
          onChange={(name) => {
            setInput({ ...input, name });
          }}
          onEnter={submit}
          error={errorFor('name')}
          testId={ids.name}
          autoFocus={props.autoFocus ?? false}
        />
        {moduleFields('Fields')}
        <SelectField
          label={SETUP_TEXT.accountType}
          options={ACCOUNT_TYPES.map((value) => ({ value, label: ACCOUNT_TYPE_LABEL[value] }))}
          value={input.type}
          onChange={(type) => {
            setInput({ ...input, type });
          }}
          testId={ids.type}
        />
        <TextField
          label={SETUP_TEXT.accountBalance}
          hint={SETUP_TEXT.accountBalanceHint}
          value={input.balanceText}
          inputMode="decimal"
          onChange={(balanceText) => {
            setInput({ ...input, balanceText });
          }}
          onEnter={submit}
          error={errorFor('balance')}
          testId={ids.balance}
        />
      </FieldGrid>
      {moduleFields('Choices')}
      <ButtonRow>
        {editing === undefined ? (
          <ActionButton
            label={SETUP_TEXT.add}
            kind="add"
            emphasis={props.addNeedsAttention === true ? 'attention' : undefined}
            testId={ids.add}
            onClick={submit}
          />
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
