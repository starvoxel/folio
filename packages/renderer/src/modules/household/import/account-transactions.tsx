// ------------------------------
// account-transactions.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The Transactions card of an account's detail view, with the button that imports into it (S1.21). */

import { useRef, useState, type ReactElement } from 'react';

import {
  accountActivity,
  PENDING_COMMAND,
  pendingTransactions,
  type CommandFailure,
  type PendingCommand,
} from '@folio/core';
import { FILE_EVENT_KIND, PENDING_OUTCOME } from '@folio/host-api';

import { useAppServices } from '../../../app/app-services.js';
import { openImport } from '../../../app/app-state.js';
import { testIds } from '../../../app/test-ids.js';
import { useOpenBudget } from '../../../app/use-open-budget.js';
import type { AccountCardProps } from '../../../module-host/ui-module-host.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ErrorBanner,
  SecondaryText,
} from '../../../ui/fluent/index.js';
import { householdSettingsOf } from '../account-settings.js';
import { IMPORT_ENTRY_TEXT, pendingRefusalText } from './import-messages.js';
import { PendingList } from './pending-list.js';

/** What settling a pending transaction logs and says. */
const SETTLED = {
  [PENDING_COMMAND.removePending]: {
    outcome: PENDING_OUTCOME.removed,
    text: IMPORT_ENTRY_TEXT.pendingRemoved,
  },
  [PENDING_COMMAND.keepPending]: {
    outcome: PENDING_OUTCOME.kept,
    text: IMPORT_ENTRY_TEXT.pendingKept,
  },
} as const;

/** What was last settled. The count makes the same outcome twice two announcements. */
interface Settled {
  readonly text: string;
  readonly count: number;
}

/**
 * The card. Settling a pending transaction takes away the button that did it, so focus moves to the
 * card's title and the outcome is announced.
 * @param props - The budget and the account.
 * @returns How many transactions the account has, those still pending, and Import. An archived
 *   account can only be read.
 */
export function AccountTransactions(props: AccountCardProps): ReactElement {
  const { store } = useAppServices();
  const accountId = props.account.id;
  const open = useOpenBudget();
  const heading = useRef<HTMLHeadingElement>(null);
  const [failure, setFailure] = useState<CommandFailure | null>(null);
  const [settled, setSettled] = useState<Settled | null>(null);
  const pending = pendingTransactions(props.model, accountId);
  const count = accountActivity(props.model, accountId).transactions.length + pending.length;
  const ids = testIds.accounts.detail;
  // Without settings an account is left out of imports.
  const canImport = !props.isArchived && householdSettingsOf(props.model, accountId) !== null;
  const settle = (command: PendingCommand): void => {
    if (open === null) {
      return;
    }
    const result = open.document.dispatch(command);
    setFailure(result.ok ? null : result.error);
    if (!result.ok) {
      setSettled(null);
      return;
    }
    const { outcome, text } = SETTLED[command.kind];
    open.document.report({ kind: FILE_EVENT_KIND.pendingSettled, outcome });
    setSettled((before) => ({ text, count: (before?.count ?? 0) + 1 }));
    heading.current?.focus();
  };
  return (
    <Card title={IMPORT_ENTRY_TEXT.cardTitle} headingRef={heading}>
      <SecondaryText>
        {count === 0 ? IMPORT_ENTRY_TEXT.empty : IMPORT_ENTRY_TEXT.imported(count)}
      </SecondaryText>
      {failure !== null && (
        <ErrorBanner message={pendingRefusalText(failure)} testId={ids.pendingError} />
      )}
      {/* Always there, so a screen reader announces the text when it appears. */}
      <div role="status" data-testid={ids.pendingStatus}>
        {settled !== null && <SecondaryText key={settled.count}>{settled.text}</SecondaryText>}
      </div>
      {pending.length > 0 && (
        <>
          <SecondaryText>
            {IMPORT_ENTRY_TEXT.pendingNote(props.model.householdPreferences.pendingWaitDays)}
          </SecondaryText>
          <PendingList pending={pending} onSettle={props.isArchived ? null : settle} />
        </>
      )}
      {canImport && (
        <ButtonRow>
          <ActionButton
            label={IMPORT_ENTRY_TEXT.importCsv}
            icon="import"
            onClick={() => {
              store.setState((state) => openImport(state, { files: [], accountId }));
            }}
            testId={ids.importCsv}
          />
        </ButtonRow>
      )}
    </Card>
  );
}
