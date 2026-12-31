// ------------------------------
// pending-list.tsx
//
// Author: Starvoxel AI Agent - 2026-12-29
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The pending transactions of an account, each with the buttons that settle one (I1.27). */

import type { ReactElement } from 'react';

import { PENDING_COMMAND, type PendingCommand, type PendingTransaction } from '@folio/core';

import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel } from '../../../app/month-label.js';
import { testIds } from '../../../app/test-ids.js';
import {
  ActionButton,
  CellActions,
  RowMarks,
  VirtualTable,
  type RowMark,
  type VirtualColumn,
} from '../../../ui/fluent/index.js';
import { IMPORT_ENTRY_TEXT } from './import-messages.js';

/** Properties of `PendingList`. */
export interface PendingListProps {
  readonly pending: readonly PendingTransaction[];
  /** Settles one; null when the account can only be read. */
  readonly onSettle: ((command: PendingCommand) => void) | null;
}

const COLUMNS: readonly VirtualColumn[] = [
  { key: 'date', title: IMPORT_ENTRY_TEXT.pendingDate, share: 1.4 },
  { key: 'description', title: IMPORT_ENTRY_TEXT.pendingDescription, share: 2.4 },
  { key: 'amount', title: IMPORT_ENTRY_TEXT.pendingAmount, align: 'end', share: 1.2 },
  { key: 'status', title: IMPORT_ENTRY_TEXT.pendingStatus, share: 1.6 },
];

const ACTIONS: VirtualColumn = {
  key: 'actions',
  title: IMPORT_ENTRY_TEXT.pendingActions,
  share: 3,
};

/**
 * @param entry - A pending transaction.
 * @param entry.isUnresolved - Whether it should have posted by now.
 * @returns Its marks.
 */
function marksOf({ isUnresolved }: PendingTransaction): readonly RowMark[] {
  return [
    { label: IMPORT_ENTRY_TEXT.pending, tone: 'plain' },
    ...(isUnresolved ? [{ label: IMPORT_ENTRY_TEXT.unresolved, tone: 'warning' } as const] : []),
  ];
}

/**
 * The list, earliest first.
 * @param props - The transactions and the handler.
 * @returns The table element.
 */
export function PendingList(props: PendingListProps): ReactElement {
  const { pending, onSettle } = props;
  const ids = testIds.accounts.detail;
  return (
    <VirtualTable
      label={IMPORT_ENTRY_TEXT.pendingLabel}
      columns={onSettle === null ? COLUMNS : [...COLUMNS, ACTIONS]}
      rowCount={pending.length}
      rowAt={(index) => {
        const entry = pending[index];
        if (entry === undefined) {
          return { id: String(index), cells: {} };
        }
        const { id, date, description, amount } = entry.transaction;
        const day = formatDayLabel(date);
        const nameOf = (action: string): string =>
          IMPORT_ENTRY_TEXT.pendingAction(action, day, description);
        return {
          id,
          cells: {
            date: day,
            description,
            amount: formatMoney(amount),
            status: <RowMarks marks={marksOf(entry)} />,
            actions: onSettle !== null && (
              <CellActions>
                <ActionButton
                  label={IMPORT_ENTRY_TEXT.keepPending}
                  accessibleName={nameOf(IMPORT_ENTRY_TEXT.keepPending)}
                  icon="finish"
                  onClick={() => {
                    onSettle({ kind: PENDING_COMMAND.keepPending, id });
                  }}
                  testId={ids.pendingKeep(index + 1)}
                />
                <ActionButton
                  label={IMPORT_ENTRY_TEXT.removePending}
                  accessibleName={nameOf(IMPORT_ENTRY_TEXT.removePending)}
                  kind="delete"
                  onClick={() => {
                    onSettle({ kind: PENDING_COMMAND.removePending, id });
                  }}
                  testId={ids.pendingRemove(index + 1)}
                />
              </CellActions>
            ),
          },
        };
      }}
      testId={ids.pending}
    />
  );
}
