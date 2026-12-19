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

import type { ReactElement } from 'react';

import { MODULE, type IdSource } from '@folio/core';

import { AccountForm } from '../../accounts/account-form.js';
import { testIds } from '../../app/test-ids.js';
import { formatMoney } from '../../app/money-label.js';
import { FieldGroup, ItemTable, SecondaryText, type ItemColumn } from '../../ui/fluent/index.js';
import { addDraftAccount, removeDraftAccount } from '../setup-draft.js';
import { ACCOUNT_TYPE_LABEL, SETUP_TEXT } from '../setup-messages.js';
import type { StepProps } from './step-props.js';

const COLUMNS: readonly ItemColumn[] = [
  { key: 'name', title: SETUP_TEXT.columnAccount },
  { key: 'type', title: SETUP_TEXT.columnType },
  { key: 'balance', title: SETUP_TEXT.columnBalance, align: 'end' },
];

/**
 * @param props - The draft, the id source and the handler.
 * @returns The accounts entered and a form to add another.
 */
export function AccountsStep(props: StepProps & { readonly ids: IdSource }): ReactElement {
  const { draft, onChange } = props;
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
        <AccountForm
          household={draft.modules.includes(MODULE.household)}
          ids={props.ids}
          testIds={testIds.setup.accountForm}
          onAdd={(account) => {
            onChange(addDraftAccount(draft, account));
            return true;
          }}
        />
      </FieldGroup>
    </>
  );
}
