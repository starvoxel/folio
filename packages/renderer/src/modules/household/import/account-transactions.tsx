// ------------------------------
// account-transactions.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Transactions card of an account's detail view, with the button that imports into it (S1.21). */

import type { ReactElement } from 'react';

import { accountActivity } from '@folio/core';

import { useAppServices } from '../../../app/app-services.js';
import { openImport } from '../../../app/app-state.js';
import { testIds } from '../../../app/test-ids.js';
import type { AccountCardProps } from '../../../module-host/ui-module-host.js';
import { ActionButton, ButtonRow, Card, SecondaryText } from '../../../ui/fluent/index.js';
import { IMPORT_ENTRY_TEXT } from './import-messages.js';

/**
 * The card.
 * @param props - The budget and the account.
 * @returns How many transactions the account has, and Import unless it is archived.
 */
export function AccountTransactions(props: AccountCardProps): ReactElement {
  const { store } = useAppServices();
  const accountId = props.account.id;
  const count = accountActivity(props.model, accountId).transactions.length;
  return (
    <Card title={IMPORT_ENTRY_TEXT.cardTitle}>
      <SecondaryText>
        {count === 0 ? IMPORT_ENTRY_TEXT.empty : IMPORT_ENTRY_TEXT.imported(count)}
      </SecondaryText>
      {!props.isArchived && (
        <ButtonRow>
          <ActionButton
            label={IMPORT_ENTRY_TEXT.importCsv}
            icon="import"
            onClick={() => {
              store.setState((state) => openImport(state, { files: [], accountId }));
            }}
            testId={testIds.accounts.detail.importCsv}
          />
        </ButtonRow>
      )}
    </Card>
  );
}
