// ------------------------------
// accounts-content.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The body of the Accounts page for an open budget: the accounts list with the collapsed archived
 * list (S1.14, S1.16) and the add-account form (S1.9), or one account's detail view.
 */

import { useEffect, useRef, useState, type ReactElement } from 'react';

import type { BudgetModel, Command, CommandFailure, Id, IdSource, LocalDate } from '@folio/core';

import { AccountForm } from '../accounts/account-form.js';
import { testIds } from '../app/test-ids.js';
import { accountLists, accountView, type AccountSummary } from '../accounts/account-view.js';
import { accountTexts } from '../accounts/account-text.js';
import { ACCOUNTS_TEXT, commandFailureText } from '../accounts/accounts-messages.js';
import { UI_REGISTRY } from '../ui-startup.js';
import { accountCommands, type DraftAccount } from '../setup/setup-draft.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  CollapsedSection,
  DataTable,
  ErrorBanner,
  SecondaryText,
  type DataColumn,
  type DataRow,
} from '../ui/fluent/index.js';
import { AccountDetail } from './account-detail.js';

/** Properties of `AccountsContent`. */
export interface AccountsContentProps {
  readonly model: BudgetModel;
  readonly today: LocalDate;
  /** Supplies the ids of accounts added here. */
  readonly ids: IdSource;
  /** Runs a command on the open budget; returns why it was refused, or null. */
  readonly onCommand: (command: Command) => CommandFailure | null;
  /** Opens the import dialog with an account chosen. */
  readonly onImport: (accountId: Id<'Account'>) => void;
}

// The modules' other facts are left to the detail view: they are not needed day to day.
const COLUMNS: readonly DataColumn[] = [
  { key: 'name', title: ACCOUNTS_TEXT.columnName },
  { key: 'type', title: ACCOUNTS_TEXT.columnType },
  ...UI_REGISTRY.accountFacts
    .filter((fact) => fact.section === null)
    .map(({ key, title }) => ({ key, title })),
  { key: 'dataThrough', title: ACCOUNTS_TEXT.columnDataThrough },
];

/**
 * @param summary - One account.
 * @returns The text of each column of its row.
 */
function cellsOf(summary: AccountSummary): Readonly<Record<string, string>> {
  const texts = accountTexts(summary);
  return {
    name: summary.account.name,
    type: texts.type,
    ...Object.fromEntries(summary.facts.map(({ key, value }) => [key, value])),
    dataThrough: texts.dataThrough,
  };
}

/**
 * The accounts list or one account's detail view. Which account is open is transient UI state;
 * coming back from it puts focus on its row again.
 * @param props - The model, today's date and the command handler.
 * @returns The content element.
 */
export function AccountsContent(props: AccountsContentProps): ReactElement {
  const [openId, setOpenId] = useState<Id<'Account'> | null>(null);
  const [lastOpened, setLastOpened] = useState<Id<'Account'> | null>(null);
  const [focusList, setFocusList] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addFailure, setAddFailure] = useState<string | null>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const view = openId === null ? null : accountView(props.model, openId);

  // After a delete the row that opened the account is gone, so the list's title takes focus.
  useEffect(() => {
    if (focusList) {
      listHeading.current?.focus();
      setFocusList(false);
    }
  }, [focusList]);

  if (view !== null) {
    return (
      <AccountDetail
        view={view}
        today={props.today}
        onCommand={props.onCommand}
        onImport={() => {
          props.onImport(view.account.id);
        }}
        onBack={() => {
          setOpenId(null);
        }}
        onDeleted={() => {
          setOpenId(null);
          setLastOpened(null);
          setFocusList(true);
        }}
      />
    );
  }

  // The account and its starting balance are two commands; a refusal stops at the one refused.
  const { enabledModules } = props.model.settings;
  const add = (account: DraftAccount): boolean => {
    for (const command of accountCommands(account, UI_REGISTRY, enabledModules)) {
      const refused = props.onCommand(command);
      if (refused !== null) {
        setAddFailure(commandFailureText(refused));
        return false;
      }
    }
    setAdding(false);
    setAddFailure(null);
    setLastOpened(account.id);
    return true;
  };

  const lists = accountLists(props.model);
  const toRow = (summary: AccountSummary): DataRow => ({
    id: summary.account.id,
    cells: cellsOf(summary),
    openLabel: ACCOUNTS_TEXT.open(summary.account.name),
    openTestId: testIds.accounts.row(summary.account.id),
    onOpen: () => {
      setOpenId(summary.account.id);
      setLastOpened(summary.account.id);
    },
    focused: summary.account.id === lastOpened,
  });

  return (
    <>
      <Card title={ACCOUNTS_TEXT.listTitle} headingRef={listHeading}>
        {lists.active.length === 0 ? (
          <SecondaryText>{ACCOUNTS_TEXT.empty}</SecondaryText>
        ) : (
          <DataTable
            label={ACCOUNTS_TEXT.listLabel}
            columns={COLUMNS}
            rows={lists.active.map(toRow)}
            testId={testIds.accounts.list}
          />
        )}
        {!adding && (
          <ButtonRow>
            <ActionButton
              label={ACCOUNTS_TEXT.addAccount}
              kind="add"
              onClick={() => {
                setAdding(true);
              }}
              testId={testIds.accounts.add}
            />
          </ButtonRow>
        )}
      </Card>
      {adding && (
        <Card title={ACCOUNTS_TEXT.addTitle}>
          {addFailure !== null && (
            <ErrorBanner message={addFailure} testId={testIds.accounts.addError} />
          )}
          <AccountForm
            modules={enabledModules}
            ids={props.ids}
            testIds={testIds.accounts.addForm}
            onSubmit={add}
            onCancel={() => {
              setAdding(false);
              setAddFailure(null);
              setFocusList(true);
            }}
            autoFocus
          />
        </Card>
      )}
      {lists.archived.length > 0 && (
        <Card>
          <CollapsedSection
            title={ACCOUNTS_TEXT.archivedTitle(lists.archived.length)}
            testId={testIds.accounts.archived}
            defaultOpen={lists.archived.some((summary) => summary.account.id === lastOpened)}
            prominent
          >
            <DataTable
              label={ACCOUNTS_TEXT.archivedLabel}
              columns={COLUMNS}
              rows={lists.archived.map(toRow)}
              testId={testIds.accounts.archivedList}
            />
          </CollapsedSection>
        </Card>
      )}
    </>
  );
}
