// ------------------------------
// accounts-content.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The body of the Accounts page for an open budget: the accounts list with the collapsed archived
 * list (S1.14, S1.16), or one account's detail view.
 */

import { useState, type ReactElement } from 'react';

import type { BudgetModel, Command, CommandFailure, Id, LocalDate } from '@folio/core';

import { formatDayLabel } from '../app/month-label.js';
import { testIds } from '../app/test-ids.js';
import { accountLists, accountView, type AccountSummary } from '../accounts/account-view.js';
import { ACCOUNTS_TEXT, TREATMENT_LABEL } from '../accounts/accounts-messages.js';
import { ACCOUNT_TYPE_LABEL } from '../setup/setup-messages.js';
import {
  Card,
  CollapsedSection,
  DataTable,
  SecondaryText,
  type DataColumn,
  type DataRow,
} from '../ui/fluent/index.js';
import { AccountDetail } from './account-detail.js';

/** Properties of `AccountsContent`. */
export interface AccountsContentProps {
  readonly model: BudgetModel;
  readonly today: LocalDate;
  /** Runs a command on the open budget; returns why it was refused, or null. */
  readonly onCommand: (command: Command) => CommandFailure | null;
}

const COLUMNS: readonly DataColumn[] = [
  { key: 'name', title: ACCOUNTS_TEXT.columnName },
  { key: 'type', title: ACCOUNTS_TEXT.columnType },
  { key: 'provider', title: ACCOUNTS_TEXT.columnProvider },
  { key: 'dataThrough', title: ACCOUNTS_TEXT.columnDataThrough },
  { key: 'analysis', title: ACCOUNTS_TEXT.columnAnalysis },
  { key: 'treatment', title: ACCOUNTS_TEXT.columnTreatment },
];

/**
 * @param summary - One account.
 * @returns The text of each column of its row.
 */
function cellsOf(summary: AccountSummary): Readonly<Record<string, string>> {
  const { account, detail } = summary;
  const household = detail.household;
  return {
    name: account.name,
    type: ACCOUNT_TYPE_LABEL[account.type],
    dataThrough:
      detail.coveredThrough === null ? ACCOUNTS_TEXT.noData : formatDayLabel(detail.coveredThrough),
    ...(household === null
      ? {
          provider: ACCOUNTS_TEXT.notTracked,
          analysis: ACCOUNTS_TEXT.notTracked,
          treatment: ACCOUNTS_TEXT.notTracked,
        }
      : {
          provider: household.provider ?? ACCOUNTS_TEXT.noProvider,
          analysis: household.includeInAnalysis ? ACCOUNTS_TEXT.included : ACCOUNTS_TEXT.excluded,
          treatment: TREATMENT_LABEL[household.transferTreatment],
        }),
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
  const view = openId === null ? null : accountView(props.model, openId);

  if (view !== null) {
    return (
      <AccountDetail
        view={view}
        today={props.today}
        onCommand={props.onCommand}
        onBack={() => {
          setOpenId(null);
        }}
      />
    );
  }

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
      <Card title={ACCOUNTS_TEXT.listTitle}>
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
      </Card>
      {lists.archived.length > 0 && (
        <CollapsedSection
          title={ACCOUNTS_TEXT.archivedTitle(lists.archived.length)}
          testId={testIds.accounts.archived}
        >
          <DataTable
            label={ACCOUNTS_TEXT.archivedLabel}
            columns={COLUMNS}
            rows={lists.archived.map(toRow)}
            testId={testIds.accounts.archivedList}
          />
        </CollapsedSection>
      )}
    </>
  );
}
