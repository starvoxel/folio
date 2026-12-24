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

import { useRef, useState, type ReactElement } from 'react';

import type { Command, CommandFailure, LocalDate } from '@folio/core';

import { testIds } from '../app/test-ids.js';
import {
  ACCOUNT_ACTION,
  ACTION_IS_RISKY,
  actionCommand,
  enterBalanceCommand,
  type AccountAction,
  type AccountView,
} from '../accounts/account-view.js';
import type { AccountFactSection } from '../module-host/ui-module-host.js';
import { accountTexts } from '../accounts/account-text.js';
import {
  ACCOUNTS_TEXT,
  ACTION_LABEL,
  BALANCE_FAILURE_TEXT,
  commandFailureText,
} from '../accounts/accounts-messages.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  CollapsedSection,
  ConfirmDialog,
  DetailList,
  ErrorBanner,
  SecondaryText,
  TextField,
  type AppIconName,
  type DetailItem,
} from '../ui/fluent/index.js';

const ACTION_ICON: Readonly<Record<AccountAction, AppIconName>> = {
  [ACCOUNT_ACTION.archive]: 'archive',
  [ACCOUNT_ACTION.unarchive]: 'unarchive',
  [ACCOUNT_ACTION.delete]: 'delete',
};

/** Properties of `AccountDetail`. */
export interface AccountDetailProps {
  readonly view: AccountView;
  readonly today: LocalDate;
  /** Runs a command on the open budget; returns why it was refused, or null. */
  readonly onCommand: (command: Command) => CommandFailure | null;
  /** Opens the import dialog with this account chosen (S1.21). */
  readonly onImport: () => void;
  readonly onBack: () => void;
  /** Called once the account is deleted, so the list can take focus. */
  readonly onDeleted: () => void;
}

/**
 * @param view - The account.
 * @param section - A collapsed section, or null for the facts always shown.
 * @returns The modules' facts there.
 */
function factItems(view: AccountView, section: AccountFactSection | null): readonly DetailItem[] {
  return view.facts
    .filter((fact) => fact.section?.testId === section?.testId)
    .map(({ title, value, testId }) => ({ label: title, value, testId }));
}

/**
 * @param view - The account.
 * @returns The collapsed sections the modules put facts in, each once.
 */
function sectionsOf(view: AccountView): readonly AccountFactSection[] {
  const sections = view.facts.flatMap(({ section }) => (section === null ? [] : [section]));
  return [...new Map(sections.map((section) => [section.testId, section])).values()];
}

/**
 * @param view - The account.
 * @returns The labelled values the detail view lists.
 */
function detailItems(view: AccountView): readonly DetailItem[] {
  const texts = accountTexts(view);
  const ids = testIds.accounts.detail;
  return [
    { label: ACCOUNTS_TEXT.columnType, value: texts.type, testId: ids.type },
    { label: texts.balanceLabel, value: texts.balance, testId: ids.balance },
    { label: ACCOUNTS_TEXT.columnDataThrough, value: texts.dataThrough, testId: ids.dataThrough },
    ...factItems(view, null),
  ];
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
  const [correcting, setCorrecting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // A change can remove the focused control (Archive becomes Unarchive, the balance form goes),
  // so focus moves to the account's title, which stays.
  const run = (command: Command): boolean => {
    const refused = props.onCommand(command);
    setFailure(refused === null ? null : commandFailureText(refused));
    if (refused === null) {
      heading.current?.focus();
    }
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
      setCorrecting(false);
    }
  };
  const stopCorrecting = (): void => {
    setCorrecting(false);
    setBalance('');
    setBalanceError(undefined);
    heading.current?.focus();
  };
  const correctable = view.correctableStartingBalance;
  // Entering a first balance and correcting the starting balance share one field and Save button.
  const balanceForm = view.canEnterBalance || (correctable !== null && correcting);

  const button = (action: AccountAction): ReactElement => (
    <ActionButton
      key={action}
      label={ACTION_LABEL[action]}
      emphasis={ACTION_IS_RISKY[action] ? 'danger' : 'secondary'}
      icon={ACTION_ICON[action]}
      onClick={() => {
        act(action);
      }}
      testId={ids.action(action)}
    />
  );
  const safe = view.actions.filter((action) => !ACTION_IS_RISKY[action]);
  const risky = view.actions.filter((action) => ACTION_IS_RISKY[action]);

  return (
    <>
      <div>
        <ActionButton
          label={ACCOUNTS_TEXT.back}
          emphasis="subtle"
          icon="back"
          onClick={props.onBack}
          testId={ids.back}
          autoFocus
        />
      </div>
      <Card
        title={view.account.name}
        headingRef={heading}
        aside={{ text: accountTexts(view).status, testId: ids.status }}
      >
        {failure !== null && <ErrorBanner message={failure} testId={ids.error} />}
        <DetailList items={detailItems(view)} />
        {sectionsOf(view).map((section) => (
          <CollapsedSection
            key={section.testId}
            title={section.title}
            testId={section.testId}
            headingLevel="h3"
          >
            <DetailList items={factItems(view, section)} />
          </CollapsedSection>
        ))}
        {balanceForm && (
          <>
            <TextField
              label={
                view.canEnterBalance ? ACCOUNTS_TEXT.enterBalance : ACCOUNTS_TEXT.correctBalance
              }
              hint={
                view.canEnterBalance
                  ? ACCOUNTS_TEXT.enterBalanceHint
                  : ACCOUNTS_TEXT.correctBalanceHint
              }
              value={balance}
              inputMode="decimal"
              width="short"
              onChange={setBalance}
              onEnter={saveBalance}
              error={balanceError}
              testId={ids.balanceInput}
              autoFocus={correcting}
            />
            <ButtonRow>
              <ActionButton
                label={ACCOUNTS_TEXT.saveBalance}
                kind="save"
                onClick={saveBalance}
                testId={ids.balanceSave}
              />
              {correcting && (
                <ActionButton
                  label={ACCOUNTS_TEXT.cancel}
                  kind="cancel"
                  onClick={stopCorrecting}
                  testId={ids.balanceCancel}
                />
              )}
            </ButtonRow>
          </>
        )}
        {correctable !== null && !correcting && (
          <div>
            <ActionButton
              label={ACCOUNTS_TEXT.changeBalance}
              emphasis="subtle"
              icon="edit"
              onClick={() => {
                setBalance(correctable);
                setBalanceError(undefined);
                setCorrecting(true);
              }}
              testId={ids.balanceChange}
            />
          </div>
        )}
        {view.detail.archived && <SecondaryText>{ACCOUNTS_TEXT.archivedNote}</SecondaryText>}
        {safe.length > 0 && <ButtonRow>{safe.map(button)}</ButtonRow>}
        {risky.length > 0 && (
          <CollapsedSection title={ACCOUNTS_TEXT.manageTitle} testId={ids.manage} headingLevel="h3">
            <SecondaryText>{ACCOUNTS_TEXT.manageNote}</SecondaryText>
            <ButtonRow>{risky.map(button)}</ButtonRow>
          </CollapsedSection>
        )}
      </Card>
      <Card title={ACCOUNTS_TEXT.transactionsTitle}>
        <SecondaryText>
          {view.transactionCount === 0
            ? ACCOUNTS_TEXT.transactionsEmpty
            : ACCOUNTS_TEXT.transactionsImported(view.transactionCount)}
        </SecondaryText>
        {!view.detail.archived && (
          <ButtonRow>
            <ActionButton
              label={ACCOUNTS_TEXT.importCsv}
              icon="import"
              onClick={props.onImport}
              testId={ids.importCsv}
            />
          </ButtonRow>
        )}
      </Card>
      <ConfirmDialog
        open={confirmingDelete}
        title={ACCOUNTS_TEXT.deleteTitle}
        message={ACCOUNTS_TEXT.deleteMessage}
        confirmLabel={ACCOUNTS_TEXT.deleteConfirm}
        cancelLabel={ACCOUNTS_TEXT.cancel}
        confirmKind="delete"
        onConfirm={() => {
          setConfirmingDelete(false);
          if (run(actionCommand(ACCOUNT_ACTION.delete, view.account.id, props.today))) {
            props.onDeleted();
          }
        }}
        onCancel={() => {
          setConfirmingDelete(false);
        }}
        testId={testIds.dialog.deleteAccount}
      />
    </>
  );
}
