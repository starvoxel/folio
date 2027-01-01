// ------------------------------
// missing-pending-list.tsx
//
// Author: Starvoxel AI Agent - 2026-12-31
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The part of the import preview that lists what the file no longer has and the import removes. */

import type { ReactElement } from 'react';

import type { Id, MissingPending } from '@folio/core';

import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel } from '../../../app/month-label.js';
import { householdIds } from '../test-ids.js';
import {
  RowCheckbox,
  VirtualTable,
  WarningPanel,
  type VirtualColumn,
} from '../../../ui/fluent/index.js';
import { IMPORT_TEXT } from './import-messages.js';

const COLUMNS: readonly VirtualColumn[] = [
  { key: 'date', title: IMPORT_TEXT.columnDate, share: 1.6 },
  { key: 'description', title: IMPORT_TEXT.columnDescription, share: 3 },
  { key: 'amount', title: IMPORT_TEXT.columnAmount, align: 'end', share: 1.1 },
  { key: 'seen', title: IMPORT_TEXT.columnSeen, share: 1.6 },
  { key: 'clear', title: IMPORT_TEXT.columnClear, share: 1 },
];

/** Properties of `MissingPendingList`. */
export interface MissingPendingListProps {
  readonly missing: readonly MissingPending[];
  readonly onChoose: (id: Id<'Transaction'>, isCleared: boolean) => void;
}

/**
 * List the pending transactions the import removes (I1.28), each with a checkbox to keep it.
 * @param props - The transactions and the handler.
 * @returns The warning and the list, or nothing when there are none.
 */
export function MissingPendingList(props: MissingPendingListProps): ReactElement | null {
  const { missing, onChoose } = props;
  if (missing.length === 0) {
    return null;
  }
  return (
    <WarningPanel
      title={IMPORT_TEXT.missing}
      message={IMPORT_TEXT.missingNote}
      testId={householdIds.importCsv.warning('missing')}
    >
      <VirtualTable
        label={IMPORT_TEXT.missingRows}
        columns={COLUMNS}
        rowCount={missing.length}
        rowAt={(index) => {
          const held = missing[index];
          if (held === undefined) {
            return { id: String(index), cells: {} };
          }
          const date = formatDayLabel(held.date);
          const amount = formatMoney(held.amount);
          return {
            id: held.id,
            muted: !held.isCleared,
            cells: {
              date,
              description: held.description,
              amount,
              seen: formatDayLabel(held.seenOn),
              clear: (
                <RowCheckbox
                  label={IMPORT_TEXT.clearRow(date, held.description, amount)}
                  checked={held.isCleared}
                  onChange={(isCleared) => {
                    onChoose(held.id, isCleared);
                  }}
                  testId={householdIds.importCsv.clear(index)}
                />
              ),
            },
          };
        }}
        testId={householdIds.importCsv.missing}
        tone="warning"
      />
    </WarningPanel>
  );
}
