// ------------------------------
// line-detail.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * One transaction that no transfer covers yet: pair it by hand (T1.2), or mark it as a transfer out
 * to savings or spending (T1.13).
 */

import { useState, type ReactElement } from 'react';

import { TRANSFER_DESTINATION, type FileLine } from '@folio/core';

import { formatMoney } from '../../../app/money-label.js';
import { formatDayLabel } from '../../../app/month-label.js';
import { householdIds } from '../test-ids.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  CellText,
  ChoiceGroup,
  DetailList,
  ErrorBanner,
  FieldGroup,
  SecondaryText,
  VirtualTable,
  type VirtualColumn,
} from '../../../ui/fluent/index.js';
import type { TransferLine } from './transfer-view.js';
import { COUNTS_AS_TEXT, lineActionName, TRANSFERS_TEXT } from './transfers-messages.js';

const CANDIDATE_COLUMNS: readonly VirtualColumn[] = [
  { key: 'account', title: TRANSFERS_TEXT.account, share: 3 },
  { key: 'amount', title: TRANSFERS_TEXT.amount, align: 'end', share: 1.2 },
  { key: 'actions', title: TRANSFERS_TEXT.actions, share: 1.3 },
];

const DESTINATIONS = [TRANSFER_DESTINATION.savings, TRANSFER_DESTINATION.spending] as const;

/** What an untracked transfer out can count as. */
export type OutDestination = (typeof DESTINATIONS)[number];

/** Properties of `LineDetail`. */
export interface LineDetailProps {
  readonly line: TransferLine;
  /** What it can be paired with, closest date first. */
  readonly candidates: readonly TransferLine[];
  /** Why pairing or marking it was refused when last tried; null otherwise. */
  readonly refused: string | null;
  readonly onBack: () => void;
  readonly onPair: (other: FileLine) => void;
  readonly onMark: (countsAs: OutDestination) => void;
}

/**
 * The transaction, what it can pair with, and the transfer-out choice when money left.
 * @param props - The line, the candidates and the handlers.
 * @returns The card element.
 */
export function LineDetail(props: LineDetailProps): ReactElement {
  const { line, candidates } = props;
  const ids = householdIds.transfers;
  return (
    <Card title={TRANSFERS_TEXT.lineTitle}>
      <div>
        <ActionButton
          label={TRANSFERS_TEXT.back}
          emphasis="subtle"
          icon="back"
          onClick={props.onBack}
          testId={ids.back}
          autoFocus
        />
      </div>
      {props.refused !== null && <ErrorBanner message={props.refused} testId={ids.error} />}
      <DetailList
        items={[
          { label: TRANSFERS_TEXT.account, value: line.accountName, testId: ids.fact('account') },
          {
            label: TRANSFERS_TEXT.date,
            value: formatDayLabel(line.date),
            testId: ids.fact('date'),
          },
          {
            label: TRANSFERS_TEXT.description,
            value: line.description,
            testId: ids.fact('description'),
          },
          {
            label: TRANSFERS_TEXT.amount,
            value: formatMoney(line.amount),
            testId: ids.fact('amount'),
          },
        ]}
      />
      <FieldGroup label={TRANSFERS_TEXT.candidatesTitle}>
        <SecondaryText>
          {candidates.length === 0 ? TRANSFERS_TEXT.noCandidates : TRANSFERS_TEXT.candidatesNote}
        </SecondaryText>
        {candidates.length > 0 && (
          <VirtualTable
            label={TRANSFERS_TEXT.candidatesTitle}
            columns={CANDIDATE_COLUMNS}
            rowCount={candidates.length}
            rowAt={(index) => {
              const other = candidates[index];
              if (other === undefined) {
                return { id: String(index), cells: {} };
              }
              const day = formatDayLabel(other.date);
              return {
                id: `${other.ref.transactionId} ${String(other.ref.line)}`,
                cells: {
                  account: (
                    <CellText text={other.accountName} detail={`${day}, ${other.description}`} />
                  ),
                  amount: formatMoney(other.amount),
                  actions: (
                    <ActionButton
                      label={TRANSFERS_TEXT.pair}
                      accessibleName={lineActionName(TRANSFERS_TEXT.pair, other)}
                      icon="pair"
                      onClick={() => {
                        props.onPair(other);
                      }}
                      testId={ids.pair(index + 1)}
                    />
                  ),
                },
              };
            }}
            testId={ids.candidates}
          />
        )}
      </FieldGroup>
      {line.amount < 0 && <TransferOutFields onMark={props.onMark} />}
    </Card>
  );
}

/**
 * The choice of what an untracked transfer out counts as.
 * @param props - The handler.
 * @param props.onMark - Marks the transaction.
 * @returns The group element.
 */
function TransferOutFields(props: { readonly onMark: LineDetailProps['onMark'] }): ReactElement {
  const ids = householdIds.transfers;
  const [countsAs, setCountsAs] = useState<OutDestination>(TRANSFER_DESTINATION.savings);
  return (
    <FieldGroup label={TRANSFERS_TEXT.markTitle}>
      <SecondaryText>{TRANSFERS_TEXT.markNote}</SecondaryText>
      <ChoiceGroup
        label={TRANSFERS_TEXT.countsAs}
        choices={DESTINATIONS.map((value) => ({
          value,
          ...COUNTS_AS_TEXT[value],
          testId: ids.countsAsOption(value),
        }))}
        value={countsAs}
        onChange={setCountsAs}
        testId={ids.countsAs}
      />
      <ButtonRow>
        <ActionButton
          label={TRANSFERS_TEXT.mark}
          icon="finish"
          onClick={() => {
            props.onMark(countsAs);
          }}
          testId={ids.mark}
        />
      </ButtonRow>
    </FieldGroup>
  );
}
