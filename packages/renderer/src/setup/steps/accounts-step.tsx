// ------------------------------
// accounts-step.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The accounts setup screen: the accounts entered so far, each editable and removable, and the
 * form that adds another or edits the one chosen.
 */

import { useState, type ReactElement } from 'react';

import type { Id, IdSource } from '@folio/core';

import { AccountForm } from '../../accounts/account-form.js';
import { testIds } from '../../app/test-ids.js';
import { formatMoney } from '../../app/money-label.js';
import { FieldGroup, ItemTable, SecondaryText, type ItemColumn } from '../../ui/fluent/index.js';
import { useAllModules } from '../../module-host/active-modules.js';
import { onlyModules, type UiRegistry } from '../../module-host/ui-module-host.js';
import {
  addDraftAccount,
  removeDraftAccount,
  replaceDraftAccount,
  type DraftAccount,
} from '../setup-draft.js';
import { ACCOUNT_TYPE_LABEL, SETUP_TEXT } from '../setup-messages.js';
import type { StepProps } from './step-props.js';

const COLUMNS: readonly ItemColumn[] = [
  { key: 'name', title: SETUP_TEXT.columnAccount },
  { key: 'type', title: SETUP_TEXT.columnType },
  { key: 'balance', title: SETUP_TEXT.columnBalance, align: 'end' },
];

/**
 * @param account - An account entered.
 * @param modules - What the modules switched on add.
 * @returns What the modules say under its name.
 */
function notesOf(
  account: DraftAccount,
  modules: Pick<UiRegistry, 'accounts'>,
): Readonly<Record<string, string>> {
  const notes = modules.accounts.flatMap((settings) => settings.noteOf(account) ?? []);
  return notes.length === 0 ? {} : { name: notes.join(', ') };
}

/**
 * @param props - The draft, the id source and the handler.
 * @returns The accounts entered and a form to add another or edit one.
 */
export function AccountsStep(props: StepProps & { readonly ids: IdSource }): ReactElement {
  const { draft, onChange } = props;
  const modules = onlyModules(useAllModules(), draft.modules);
  const [editingId, setEditingId] = useState<Id<'Account'> | null>(null);
  // The form takes focus once someone has picked an account to edit, and keeps it after.
  const [focusForm, setFocusForm] = useState(false);
  const editing = draft.accounts.find((account) => account.id === editingId);
  const stopEditing = (): void => {
    setEditingId(null);
  };
  return (
    <>
      {draft.accounts.length === 0 ? (
        <SecondaryText>{SETUP_TEXT.accountsEmpty}</SecondaryText>
      ) : (
        <ItemTable
          label={SETUP_TEXT.accountsList}
          columns={COLUMNS}
          actionsColumnTitle={SETUP_TEXT.actions}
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
            notes: notesOf(account, modules),
            ...(account.id === editingId ? { marker: SETUP_TEXT.editing } : {}),
            actions: [
              {
                icon: 'edit',
                label: SETUP_TEXT.editNamed(account.name),
                testId: testIds.setup.accountEdit(account.id),
                pressed: account.id === editingId,
                onClick: () => {
                  setEditingId(account.id);
                  setFocusForm(true);
                },
              },
              {
                icon: 'delete',
                label: SETUP_TEXT.removeNamed(account.name),
                testId: testIds.setup.accountRemove(account.id),
                onClick: () => {
                  if (account.id === editingId) {
                    stopEditing();
                  }
                  onChange(removeDraftAccount(draft, account.id));
                },
              },
            ],
          }))}
        />
      )}
      <FieldGroup
        label={
          editing === undefined ? SETUP_TEXT.addAccountTitle : SETUP_TEXT.editNamed(editing.name)
        }
      >
        <AccountForm
          key={editing?.id ?? 'new'}
          modules={modules}
          ids={props.ids}
          testIds={testIds.setup.accountForm}
          {...(editing === undefined ? {} : { editing, onCancel: stopEditing })}
          addNeedsAttention
          autoFocus={focusForm}
          onSubmit={(account) => {
            if (editing === undefined) {
              onChange(addDraftAccount(draft, account));
            } else {
              onChange(replaceDraftAccount(draft, account));
              stopEditing();
            }
            return true;
          }}
        />
      </FieldGroup>
    </>
  );
}
