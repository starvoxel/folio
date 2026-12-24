// ------------------------------
// transfer-list.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The list of suggested and decided transfers, with the buttons that decide each (T1.2). */

import type { ReactElement, ReactNode } from 'react';

import { money, TRANSFER_COMMAND, type TransferCommand } from '@folio/core';

import { formatMoney } from '../app/money-label.js';
import { formatDayLabel } from '../app/month-label.js';
import { testIds } from '../app/test-ids.js';
import {
  ActionButton,
  CellActions,
  CellText,
  RowMarks,
  VirtualTable,
  type AppIconName,
  type VirtualColumn,
  type VirtualRow,
} from '../ui/fluent/index.js';
import { TRANSFER_ROW, type TransferLine, type TransferRow } from './transfer-view.js';
import { pairActionName, transferStatus, TRANSFERS_TEXT } from './transfers-messages.js';

const COLUMNS: readonly VirtualColumn[] = [
  { key: 'from', title: TRANSFERS_TEXT.from, share: 2.7 },
  { key: 'to', title: TRANSFERS_TEXT.to, share: 2.7 },
  { key: 'amount', title: TRANSFERS_TEXT.amount, align: 'end', share: 2 },
  { key: 'status', title: TRANSFERS_TEXT.status, share: 2.4 },
  { key: 'actions', title: TRANSFERS_TEXT.actions, share: 3.5 },
];

/** A decision a row's button asks for; the caller adds the id a new one needs. */
export type TransferChoice =
  | {
      readonly kind: typeof TRANSFER_COMMAND.confirmPair | typeof TRANSFER_COMMAND.dismissPair;
      readonly from: TransferLine['ref'];
      readonly to: TransferLine['ref'];
    }
  | Extract<
      TransferCommand,
      { readonly kind: typeof TRANSFER_COMMAND.unpair | typeof TRANSFER_COMMAND.unmarkTransferOut }
    >;

/** One button of a row. */
interface RowAction {
  readonly label: string;
  readonly icon: AppIconName;
  readonly testId: (row: number) => string;
  readonly choice: TransferChoice;
}

/**
 * @param row - A row.
 * @returns Its buttons; none while a side's month is closed.
 */
function actionsOf(row: TransferRow): readonly RowAction[] {
  const ids = testIds.transfers;
  switch (row.kind) {
    case TRANSFER_ROW.suggested:
    case TRANSFER_ROW.alternative: {
      const sides = { from: row.from.ref, to: row.to.ref };
      return [
        {
          label: TRANSFERS_TEXT.confirm,
          icon: 'finish',
          testId: ids.confirm,
          choice: { kind: TRANSFER_COMMAND.confirmPair, ...sides },
        },
        {
          label: TRANSFERS_TEXT.dismiss,
          icon: 'dismiss',
          testId: ids.dismiss,
          choice: { kind: TRANSFER_COMMAND.dismissPair, ...sides },
        },
      ];
    }
    case TRANSFER_ROW.locked:
      return [];
    case TRANSFER_ROW.confirmed:
      return [
        {
          label: TRANSFERS_TEXT.unpair,
          icon: 'unpair',
          testId: ids.undo,
          choice: { kind: TRANSFER_COMMAND.unpair, id: row.key },
        },
      ];
    case TRANSFER_ROW.markedOut:
      return [
        {
          label: TRANSFERS_TEXT.unmark,
          icon: 'unpair',
          testId: ids.undo,
          choice: { kind: TRANSFER_COMMAND.unmarkTransferOut, id: row.key },
        },
      ];
  }
}

/** Properties of `TransferList`. */
export interface TransferListProps {
  readonly rows: readonly TransferRow[];
  readonly onChoose: (choice: TransferChoice) => void;
}

/**
 * The list. Each row shows both lines with their accounts, and only the rows in view are drawn.
 * @param props - The rows and the handler.
 * @returns The table element.
 */
export function TransferList(props: TransferListProps): ReactElement {
  return (
    <VirtualTable
      label={TRANSFERS_TEXT.title}
      columns={COLUMNS}
      rowCount={props.rows.length}
      rowAt={(index) => {
        const row = props.rows[index];
        return row === undefined
          ? { id: String(index), cells: {} }
          : { id: row.key, cells: cellsOf(row, index + 1, props.onChoose) };
      }}
      testId={testIds.transfers.list}
    />
  );
}

/**
 * @param row - A row.
 * @param position - Its place in the list, from 1.
 * @param onChoose - Takes the choice of the button pressed.
 * @returns The content of each cell.
 */
function cellsOf(
  row: TransferRow,
  position: number,
  onChoose: TransferListProps['onChoose'],
): VirtualRow['cells'] {
  const { from } = row;
  const to = 'to' in row ? row.to : null;
  const toName = row.kind === TRANSFER_ROW.markedOut ? TRANSFERS_TEXT.notTracked : sideName(to);
  const side = from ?? to;
  return {
    from: sideCell(from),
    to: row.kind === TRANSFER_ROW.markedOut ? toName : sideCell(to),
    // The size of what moved: which way it went is said by the From and To columns.
    amount: side === null ? '' : formatMoney(money(Math.abs(side.amount))),
    status: <RowMarks marks={[transferStatus(row)]} />,
    actions: (
      <CellActions>
        {actionsOf(row).map((action) => (
          <ActionButton
            key={action.label}
            label={action.label}
            accessibleName={pairActionName(action.label, sideName(from), toName)}
            icon={action.icon}
            onClick={() => {
              onChoose(action.choice);
            }}
            testId={action.testId(position)}
          />
        ))}
      </CellActions>
    ),
  };
}

/**
 * @param line - One side.
 * @returns Its account, with its date and description under it.
 */
function sideCell(line: TransferLine | null): ReactNode {
  return line === null ? (
    TRANSFERS_TEXT.lostLine
  ) : (
    <CellText
      text={line.accountName}
      detail={`${formatDayLabel(line.date)}, ${line.description}`}
    />
  );
}

/**
 * @param line - One side.
 * @returns Its account and day, which tell apart two matches of one line.
 */
function sideName(line: TransferLine | null): string {
  return line === null
    ? TRANSFERS_TEXT.lostLine
    : `${line.accountName}, ${formatDayLabel(line.date)}`;
}
