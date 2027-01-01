// ------------------------------
// transfers-content.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The Transfers view of an open budget: suggestions and decisions in one list, then the month's
 * transactions that are in no transfer, one of which can be opened to pair or mark it.
 */

import { useMemo, useRef, useState, type ReactElement } from 'react';

import {
  lineKey,
  newId,
  pairCandidates,
  TRANSFER_COMMAND,
  type BudgetModel,
  type Command,
  type CommandFailure,
  type FileLine,
  type Id,
  type IdSource,
  type LineRef,
  type TransferMatch,
  type YearMonth,
} from '@folio/core';

import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel, formatMonthLabel } from '../../../app/month-label.js';
import { householdIds } from '../test-ids.js';
import {
  ActionButton,
  Card,
  ErrorBanner,
  SecondaryText,
  VirtualTable,
  type VirtualColumn,
} from '../../../ui/fluent/index.js';
import { LineDetail, type OutDestination } from './line-detail.js';
import { TransferList, type TransferChoice } from './transfer-list.js';
import { lineLookup, openLinesOf, transferRows, type TransferLine } from './transfer-view.js';
import { lineActionName, TRANSFERS_TEXT, transferRefusalText } from './transfers-messages.js';

/** Properties of `TransfersContent`. */
export interface TransfersContentProps {
  readonly model: BudgetModel;
  /** The likely transfers in the budget now. */
  readonly matches: readonly TransferMatch[];
  /** The month whose other transactions are listed. */
  readonly month: YearMonth;
  /** Supplies the ids of the decisions made here. */
  readonly ids: IdSource;
  /** Runs a command on the open budget; returns why it was refused, or null. */
  readonly onCommand: (command: Command) => CommandFailure | null;
}

const LINE_COLUMNS: readonly VirtualColumn[] = [
  { key: 'date', title: TRANSFERS_TEXT.date, share: 1.6 },
  { key: 'description', title: TRANSFERS_TEXT.description, share: 2.6 },
  { key: 'account', title: TRANSFERS_TEXT.account, share: 1.9 },
  { key: 'amount', title: TRANSFERS_TEXT.amount, align: 'end', share: 1.7 },
  { key: 'actions', title: TRANSFERS_TEXT.actions, share: 2.2 },
];

/** Why a decision was refused, and whether to say so beside the open transaction or the list. */
interface Failure {
  readonly text: string;
  readonly isFromDetail: boolean;
}

/** What was last decided. The count makes the same outcome twice two announcements. */
interface Outcome {
  readonly text: string;
  readonly count: number;
}

/** What the view says once each decision is made. */
const DONE_TEXT: Readonly<Record<TransferChoice['kind'], string>> = {
  [TRANSFER_COMMAND.confirmPair]: TRANSFERS_TEXT.confirmed,
  [TRANSFER_COMMAND.dismissPair]: TRANSFERS_TEXT.dismissed,
  [TRANSFER_COMMAND.unpair]: TRANSFERS_TEXT.unpaired,
  [TRANSFER_COMMAND.unmarkTransferOut]: TRANSFERS_TEXT.unmarked,
};

/**
 * The view. A decision takes away the button that made it, so focus moves to the list's title and
 * the outcome is announced.
 * @param props - The budget, its likely transfers, the month and the command handler.
 * @returns The content element.
 */
export function TransfersContent(props: TransfersContentProps): ReactElement {
  const { model, matches, month } = props;
  const ids = householdIds.transfers;
  const [openRef, setOpenRef] = useState<LineRef | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [done, setDone] = useState<Outcome | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lineOf = useMemo(() => lineLookup(model), [model]);
  const rows = useMemo(() => transferRows(model, matches, lineOf), [model, matches, lineOf]);
  const lines = useMemo(() => openLinesOf(model, month, lineOf), [model, month, lineOf]);
  const open = openRef === null ? null : lineOf(openRef);

  const run = (command: Command, doneText: string, isFromDetail = false): void => {
    const refused = props.onCommand(command);
    setFailure(refused === null ? null : { text: transferRefusalText(refused), isFromDetail });
    setDone((before) =>
      refused === null ? { text: doneText, count: (before?.count ?? 0) + 1 } : null,
    );
    if (refused === null) {
      setOpenRef(null);
      heading.current?.focus();
    }
  };
  const nextId = (): Id<'TransferDecision'> => newId<'TransferDecision'>(props.ids);
  const choose = (choice: TransferChoice): void => {
    run('id' in choice ? choice : { ...choice, id: nextId() }, DONE_TEXT[choice.kind]);
  };
  const pair = (line: TransferLine, other: FileLine): void => {
    const [from, to] = line.amount < 0 ? [line.ref, other.ref] : [other.ref, line.ref];
    run(
      { kind: TRANSFER_COMMAND.confirmPair, id: nextId(), from, to },
      TRANSFERS_TEXT.confirmed,
      true,
    );
  };
  const mark = (line: TransferLine, countsAs: OutDestination): void => {
    run(
      {
        kind: TRANSFER_COMMAND.markTransferOut,
        id: nextId(),
        from: line.ref,
        destination: { kind: countsAs },
      },
      TRANSFERS_TEXT.marked,
      true,
    );
  };

  return (
    <>
      <Card title={TRANSFERS_TEXT.title} headingRef={heading}>
        <SecondaryText>
          {rows.length === 0
            ? TRANSFERS_TEXT.empty(model.householdPreferences.transferWindowDays)
            : TRANSFERS_TEXT.note}
        </SecondaryText>
        {failure?.isFromDetail === false && (
          <ErrorBanner message={failure.text} testId={ids.error} />
        )}
        {/* Always there, so a screen reader announces the text when it appears. */}
        <div role="status" data-testid={ids.status}>
          {done !== null && <SecondaryText key={done.count}>{done.text}</SecondaryText>}
        </div>
        {rows.length > 0 && <TransferList rows={rows} onChoose={choose} />}
      </Card>
      {open === null ? (
        <Card title={TRANSFERS_TEXT.linesTitle(formatMonthLabel(month))}>
          <SecondaryText>
            {lines.length === 0 ? TRANSFERS_TEXT.noLines : TRANSFERS_TEXT.linesNote}
          </SecondaryText>
          {lines.length > 0 && (
            <OpenLines
              lines={lines}
              onOpen={(line) => {
                setOpenRef(line.ref);
                setFailure(null);
                setDone(null);
              }}
            />
          )}
        </Card>
      ) : (
        <LineDetail
          key={lineKey(open.ref)}
          line={open}
          refused={failure?.isFromDetail === true ? failure.text : null}
          candidates={pairCandidates(model, open).flatMap(({ ref }) => lineOf(ref) ?? [])}
          onBack={() => {
            setOpenRef(null);
            setFailure(null);
            heading.current?.focus();
          }}
          onPair={(other) => {
            pair(open, other);
          }}
          onMark={(countsAs) => {
            mark(open, countsAs);
          }}
        />
      )}
    </>
  );
}

/**
 * The transactions that are in no transfer.
 * @param props - The lines and the handler.
 * @param props.lines - The lines.
 * @param props.onOpen - Opens one.
 * @returns The table element.
 */
function OpenLines(props: {
  readonly lines: readonly TransferLine[];
  readonly onOpen: (line: TransferLine) => void;
}): ReactElement {
  return (
    <VirtualTable
      label={TRANSFERS_TEXT.linesNote}
      columns={LINE_COLUMNS}
      rowCount={props.lines.length}
      rowAt={(index) => {
        const line = props.lines[index];
        if (line === undefined) {
          return { id: String(index), cells: {} };
        }
        const date = formatDayLabel(line.date);
        return {
          id: lineKey(line.ref),
          cells: {
            date,
            description: line.description,
            account: line.accountName,
            amount: formatMoney(line.amount),
            actions: (
              <ActionButton
                label={TRANSFERS_TEXT.open}
                accessibleName={lineActionName(TRANSFERS_TEXT.open, line)}
                icon="pair"
                onClick={() => {
                  props.onOpen(line);
                }}
                testId={householdIds.transfers.open(index + 1)}
              />
            ),
          },
        };
      }}
      testId={householdIds.transfers.lines}
    />
  );
}
