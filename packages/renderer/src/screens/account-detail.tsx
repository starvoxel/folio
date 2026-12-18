// ------------------------------
// account-detail.tsx
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * One account's detail view (S1.17 to S1.19, S1.22): its settings and balance, the buttons that
 * archive, unarchive or delete it, and its transactions.
 */

import { useState, type ReactElement } from 'react';

import {
  BALANCE_KIND,
  enteredBalance,
  isLiability,
  type Command,
  type CommandFailure,
  type CurrentBalance,
  type AccountType,
  type LocalDate,
} from '@folio/core';

import { formatMoney } from '../app/money-label.js';
import { formatDayLabel } from '../app/month-label.js';
import { testIds } from '../app/test-ids.js';
import {
  ACCOUNT_ACTION,
  actionCommand,
  enterBalanceCommand,
  type AccountAction,
  type AccountView,
} from '../accounts/account-view.js';
import {
  ACCOUNTS_TEXT,
  ACTION_LABEL,
  BALANCE_FAILURE_TEXT,
  commandFailureText,
  TREATMENT_LABEL,
} from '../accounts/accounts-messages.js';
import { ACCOUNT_TYPE_LABEL } from '../setup/setup-messages.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ConfirmDialog,
  DetailList,
  ErrorBanner,
  SecondaryText,
  TextField,
  type DetailItem,
} from '../ui/fluent/index.js';

/** Properties of `AccountDetail`. */
export interface AccountDetailProps {
  readonly view: AccountView;
  readonly today: LocalDate;
  /** Runs a command on the open budget; returns why it was refused, or null. */
  readonly onCommand: (command: Command) => CommandFailure | null;
  readonly onBack: () => void;
}

/**
 * @param type - The account type.
 * @param balance - Its current balance.
 * @returns The balance as the person reads it: owed amounts positive on a credit card (S1.5).
 */
function balanceText(type: AccountType, balance: CurrentBalance): string {
  if (balance.kind === BALANCE_KIND.unknown) {
    return ACCOUNTS_TEXT.balanceUnknown;
  }
  const amount = formatMoney(enteredBalance(type, balance.amount));
  return balance.asOf === null
    ? ACCOUNTS_TEXT.balanceStarting(amount)
    : ACCOUNTS_TEXT.balanceAsOf(amount, formatDayLabel(balance.asOf));
}

/**
 * @param view - The account.
 * @returns The labelled values the detail view lists.
 */
function detailItems(view: AccountView): readonly DetailItem[] {
  const { account, detail } = view;
  const ids = testIds.accounts.detail;
  const items: DetailItem[] = [
    { label: ACCOUNTS_TEXT.columnType, value: ACCOUNT_TYPE_LABEL[account.type], testId: ids.type },
    {
      label: isLiability(account.type) ? ACCOUNTS_TEXT.amountOwed : ACCOUNTS_TEXT.balance,
      value: balanceText(account.type, detail.balance),
      testId: ids.balance,
    },
    {
      label: ACCOUNTS_TEXT.columnDataThrough,
      value:
        detail.coveredThrough === null
          ? ACCOUNTS_TEXT.noData
          : formatDayLabel(detail.coveredThrough),
      testId: ids.dataThrough,
    },
  ];
  if (detail.household !== null) {
    items.push(
      {
        label: ACCOUNTS_TEXT.columnProvider,
        value: detail.household.provider ?? ACCOUNTS_TEXT.noProvider,
        testId: ids.provider,
      },
      {
        label: ACCOUNTS_TEXT.columnAnalysis,
        value: detail.household.includeInAnalysis ? ACCOUNTS_TEXT.included : ACCOUNTS_TEXT.excluded,
        testId: ids.analysis,
      },
      {
        label: ACCOUNTS_TEXT.columnTreatment,
        value: TREATMENT_LABEL[detail.household.transferTreatment],
        testId: ids.treatment,
      },
    );
  }
  items.push({
    label: ACCOUNTS_TEXT.status,
    value: detail.archived ? ACCOUNTS_TEXT.statusArchived : ACCOUNTS_TEXT.statusActive,
    testId: ids.status,
  });
  return items;
}

/**
 * One account's detail view. An archived account is read-only except for Unarchive (S1.22).
 * @param props - The account, today's date and the handlers.
 * @returns The detail element.
 */
export function AccountDetail(props: AccountDetailProps): ReactElement {
  const { view } = props;
  const ids = testIds.accounts.detail;
  const [balance, setBalance] = useState('');
  const [balanceError, setBalanceError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const run = (command: Command): boolean => {
    const refused = props.onCommand(command);
    setFailure(refused === null ? null : commandFailureText(refused));
    return refused === null;
  };
  const act = (action: AccountAction): void => {
    if (action === ACCOUNT_ACTION.delete) {
      setConfirmingDelete(true);
      return;
    }
    run(actionCommand(action, view.account.id, props.today));
  };
  const saveBalance = (): void => {
    const command = enterBalanceCommand(view.account.id, balance);
    if (!command.ok) {
      setBalanceError(BALANCE_FAILURE_TEXT[command.error]);
      return;
    }
    setBalanceError(undefined);
    if (run(command.value)) {
      setBalance('');
    }
  };

  return (
    <>
      <div>
        <ActionButton
          label={ACCOUNTS_TEXT.back}
          onClick={props.onBack}
          testId={ids.back}
          autoFocus
        />
      </div>
      <Card title={view.account.name}>
        {failure !== null && <ErrorBanner message={failure} testId={ids.error} />}
        <DetailList items={detailItems(view)} />
        {view.canEnterBalance && (
          <>
            <TextField
              label={ACCOUNTS_TEXT.enterBalance}
              hint={ACCOUNTS_TEXT.enterBalanceHint}
              value={balance}
              inputMode="decimal"
              onChange={setBalance}
              onEnter={saveBalance}
              error={balanceError}
              testId={ids.balanceInput}
            />
            <div>
              <ActionButton
                label={ACCOUNTS_TEXT.saveBalance}
                onClick={saveBalance}
                testId={ids.balanceSave}
              />
            </div>
          </>
        )}
        <ButtonRow>
          {view.actions.map((action) => (
            <ActionButton
              key={action}
              label={ACTION_LABEL[action]}
              onClick={() => {
                act(action);
              }}
              testId={ids.action(action)}
            />
          ))}
        </ButtonRow>
      </Card>
      <Card title={ACCOUNTS_TEXT.transactionsTitle}>
        <SecondaryText>{ACCOUNTS_TEXT.transactionsEmpty}</SecondaryText>
      </Card>
      <ConfirmDialog
        open={confirmingDelete}
        title={ACCOUNTS_TEXT.deleteTitle}
        message={ACCOUNTS_TEXT.deleteMessage}
        confirmLabel={ACCOUNTS_TEXT.deleteConfirm}
        cancelLabel={ACCOUNTS_TEXT.cancel}
        onConfirm={() => {
          setConfirmingDelete(false);
          run(actionCommand(ACCOUNT_ACTION.delete, view.account.id, props.today));
        }}
        onCancel={() => {
          setConfirmingDelete(false);
        }}
        testId={testIds.dialog.deleteAccount}
      />
    </>
  );
}
