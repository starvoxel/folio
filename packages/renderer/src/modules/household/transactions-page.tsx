// ------------------------------
// transactions-page.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The Transactions page: the Transfers view, until the categorization plan adds the transactions
 * themselves.
 */

import { useMemo, type ReactElement } from 'react';

import { useAppServices } from '../../app/app-services.js';
import { testIds } from '../../app/test-ids.js';
import { useAppState } from '../../app/use-app-state.js';
import { useOpenBudget } from '../../app/use-open-budget.js';
import type { OpenBudget } from '../../session/open-budget.js';
import { HOUSEHOLD_TEXT } from './messages.js';
import { likelyTransfers } from './transfer-matching.js';
import { TransfersContent } from './transfers/transfers-content.js';
import { Page } from '../../ui/fluent/index.js';

/**
 * The Transactions page, which shows while a budget is open that has Household active.
 * @returns The page element.
 */
export function TransactionsPage(): ReactElement {
  const open = useOpenBudget();
  return (
    <Page title={HOUSEHOLD_TEXT.transactions} testId={testIds.page('transactions')}>
      {open !== null && <OpenTransfers open={open} />}
    </Page>
  );
}

/**
 * The Transfers view of the open budget. The search runs when the view opens and after each change.
 * @param props - The open budget.
 * @param props.open - The budget and its state.
 * @returns The view.
 */
function OpenTransfers(props: { readonly open: OpenBudget }): ReactElement {
  const { ids, store } = useAppServices();
  const { month } = useAppState(store);
  const { document, state } = props.open;
  const { model } = state;
  const matches = useMemo(() => likelyTransfers(document, model), [document, model]);
  return (
    <TransfersContent
      model={model}
      matches={matches}
      month={month}
      ids={ids}
      onCommand={(command) => {
        const result = document.dispatch(command);
        return result.ok ? null : result.error;
      }}
    />
  );
}
