// ------------------------------
// accounts-page.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Accounts page: connects the open budget to the accounts list and detail view. */

import type { ReactElement } from 'react';

import { useAppServices } from '../app/app-services.js';
import { openImport } from '../app/app-state.js';
import { PAGES } from '../app/pages.js';
import { testIds } from '../app/test-ids.js';
import { useOpenBudget } from '../app/use-open-budget.js';
import { ACCOUNTS_TEXT } from '../accounts/accounts-messages.js';
import { Card, Page, SecondaryText } from '../ui/fluent/index.js';
import { AccountsContent } from './accounts-content.js';

/**
 * The Accounts page. With no budget open it says how to make one.
 * @returns The page element.
 */
export function AccountsPage(): ReactElement {
  const { clock, ids, store } = useAppServices();
  const open = useOpenBudget();
  return (
    <Page title={PAGES.accounts.title} testId={testIds.page('accounts')}>
      {open === null ? (
        <Card title={ACCOUNTS_TEXT.listTitle}>
          <SecondaryText>{ACCOUNTS_TEXT.noBudget}</SecondaryText>
        </Card>
      ) : (
        <AccountsContent
          model={open.state.model}
          today={clock.today()}
          ids={ids}
          onCommand={(command) => {
            const result = open.document.dispatch(command);
            return result.ok ? null : result.error;
          }}
          onImport={(accountId) => {
            store.setState((state) => openImport(state, { files: [], accountId }));
          }}
        />
      )}
    </Page>
  );
}
