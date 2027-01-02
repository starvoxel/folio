// ------------------------------
// import-dialog.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The import dialog (I1.4 to I1.13): choose a file, match its columns when Folio does not know them,
 * check every row and what each month gets, then import. It shows a step of `import-flow` and reports what the person does.
 */

import type { ReactElement } from 'react';

import {
  canReplace,
  keepsCategory,
  STAGING_FAILURE_MESSAGES,
  type Category,
  type DraftRow,
  type Id,
  type Rule,
  type ImportAccount,
  type ImportDraft,
  type LocalDate,
} from '@folio/core';

import { formatDayLabel } from '../../../app/month-label.js';
import { householdIds } from '../test-ids.js';
import {
  ActionButton,
  DetailList,
  DividedSection,
  ErrorBanner,
  FieldGrid,
  RowCheckbox,
  CellHint,
  RowMarks,
  SecondaryText,
  SelectField,
  StepDialog,
  VirtualTable,
  WarningBanner,
  type StepDialogProps,
  type VirtualColumn,
} from '../../../ui/fluent/index.js';
import {
  addedCount,
  clearedCount,
  draftOf,
  IMPORT_FLOW_KIND,
  replacedCount,
  type ImportFlow,
  type PreviewStep,
} from './import-flow.js';
import { MissingPendingList, type MissingPendingListProps } from './missing-pending-list.js';
import { IMPORT_TEXT, MAPPING_TEXT, refusalText, unreadFileText } from './import-messages.js';
import {
  canChoose,
  dataThroughAfter,
  monthTexts,
  rowMarks,
  rowTexts,
  warningsOf,
} from './import-rows.js';
import { MappingContent, type MappingContentProps } from './mapping-content.js';
import { newProfileOf } from './mapping-step.js';
import { ruleText } from '../rule-text.js';

/** Properties of `ImportDialog`. */
export interface ImportDialogProps {
  readonly flow: ImportFlow;
  /** How many more files are to be checked after this one. */
  readonly waiting: number;
  /** The accounts a file can go into. */
  readonly accounts: readonly ImportAccount[];
  readonly categories: readonly Category[];
  readonly rules: readonly Rule[];
  /** How many pending transactions will be overdue to post after the import. */
  readonly unresolved: number;
  readonly onChooseFile: () => void;
  readonly onChangeMapping: MappingContentProps['onChange'];
  /** Reads the file with the columns the person matched. */
  readonly onFinishMapping: () => void;
  readonly onChooseAccount: (accountId: Id<'Account'>) => void;
  readonly onChooseRow: (line: number, isIncluded: boolean) => void;
  /** Lets a row replace the pending transaction it matches, or not. */
  readonly onChooseReplacing: (line: number, isReplacing: boolean) => void;
  /** Removes a pending transaction the file no longer has, or keeps it. */
  readonly onChooseClearing: MissingPendingListProps['onChoose'];
  readonly onBack: () => void;
  /** Leaves this file and reads the next one. */
  readonly onNextFile: () => void;
  readonly onImport: () => void;
  readonly onClose: () => void;
}

const MONTH_COLUMNS: readonly VirtualColumn[] = [
  { key: 'month', title: IMPORT_TEXT.columnMonth, share: 2 },
  { key: 'added', title: IMPORT_TEXT.columnAdded, align: 'end' },
  { key: 'replaced', title: IMPORT_TEXT.columnReplaced, align: 'end', share: 1.2 },
  { key: 'moneyIn', title: IMPORT_TEXT.columnMoneyIn, align: 'end', share: 1.5 },
  { key: 'moneyOut', title: IMPORT_TEXT.columnMoneyOut, align: 'end', share: 1.5 },
  { key: 'duplicates', title: IMPORT_TEXT.columnDuplicates, align: 'end' },
  { key: 'skipped', title: IMPORT_TEXT.columnSkipped, align: 'end', share: 1.5 },
];

const ROW_COLUMNS: readonly VirtualColumn[] = [
  { key: 'date', title: IMPORT_TEXT.columnDate, share: 1.6 },
  { key: 'description', title: IMPORT_TEXT.columnDescription, share: 3 },
  { key: 'amount', title: IMPORT_TEXT.columnAmount, align: 'end', share: 1.1 },
  { key: 'category', title: IMPORT_TEXT.columnCategory, share: 1.3 },
  { key: 'status', title: IMPORT_TEXT.columnStatus, share: 2.4 },
  { key: 'keep', title: IMPORT_TEXT.columnKeep, share: 0.6 },
  { key: 'replace', title: IMPORT_TEXT.columnReplace, share: 1 },
];

/** The columns about replacing pending transactions, shown only when a row matches one. */
const REPLACING_COLUMNS: ReadonlySet<string> = new Set(['replaced', 'replace']);

/** Where the dialog is, as the line under its title says it. */
const PROGRESS: Readonly<Record<ImportFlow['kind'], string>> = {
  [IMPORT_FLOW_KIND.choosing]: IMPORT_TEXT.progressChoose,
  [IMPORT_FLOW_KIND.reading]: IMPORT_TEXT.progressChoose,
  [IMPORT_FLOW_KIND.mapping]: MAPPING_TEXT.progress,
  [IMPORT_FLOW_KIND.preview]: IMPORT_TEXT.progressCheck,
  [IMPORT_FLOW_KIND.done]: IMPORT_TEXT.progressDone,
};

/**
 * The first step: what the dialog does, the button that asks for a file, and why the last file
 * was not read.
 * @param props - The dialog's properties.
 * @returns The step's content.
 */
function ChooseStep(props: ImportDialogProps): ReactElement {
  const { flow } = props;
  const reading = flow.kind === IMPORT_FLOW_KIND.reading;
  return (
    <>
      <SecondaryText>{IMPORT_TEXT.intro}</SecondaryText>
      <SecondaryText>{reading ? IMPORT_TEXT.reading : IMPORT_TEXT.privacy}</SecondaryText>
      {flow.kind === IMPORT_FLOW_KIND.choosing && flow.unread !== null && (
        <ErrorBanner
          message={unreadFileText(flow.unread)}
          testId={householdIds.importCsv.fileProblem}
        />
      )}
      <div>
        <ActionButton
          label={IMPORT_TEXT.chooseFile}
          icon="import"
          onClick={props.onChooseFile}
          testId={householdIds.importCsv.chooseFile}
          autoFocus
        />
      </div>
    </>
  );
}

/**
 * The account the file goes into, with why it cannot when its provider is another one (I1.25).
 * @param props - The dialog's properties.
 * @param props.dialog - The accounts and the handler.
 * @param props.step - The preview step.
 * @returns The field, or a message when there is no account.
 */
function AccountField(props: {
  readonly dialog: ImportDialogProps;
  readonly step: PreviewStep;
}): ReactElement {
  const { accounts, onChooseAccount } = props.dialog;
  const { accountId, staged, file } = props.step;
  if (accounts.length === 0) {
    return (
      <ErrorBanner message={IMPORT_TEXT.noAccounts} testId={householdIds.importCsv.noAccounts} />
    );
  }
  const chosen = accounts.find(({ account }) => account.id === accountId);
  return (
    <FieldGrid>
      <SelectField
        label={IMPORT_TEXT.account}
        placeholder={IMPORT_TEXT.accountPlaceholder}
        options={accounts.map(({ account }) => ({ value: account.id, label: account.name }))}
        value={accountId}
        onChange={onChooseAccount}
        error={staged?.ok === false ? STAGING_FAILURE_MESSAGES[staged.error] : undefined}
        hint={
          chosen?.provider === null
            ? IMPORT_TEXT.takesProvider(file.contents.profile.name)
            : IMPORT_TEXT.accountHint
        }
        testId={householdIds.importCsv.account}
      />
    </FieldGrid>
  );
}

/**
 * @param draft - The draft.
 * @returns True when importing it would add, replace or remove no transaction.
 */
function hasNoChange(draft: ImportDraft): boolean {
  return addedCount(draft) + replacedCount(draft) + clearedCount(draft) === 0;
}

/**
 * @param draft - The draft.
 * @param through - How far the account's data runs after the import, or null with none.
 * @returns What importing it leads to, or why Import is off.
 */
function outcomeText(draft: ImportDraft, through: LocalDate | null): string {
  if (hasNoChange(draft)) {
    const { length } = draft.relisted;
    return length === 0 ? IMPORT_TEXT.nothingToAdd : IMPORT_TEXT.onlyRelisted(length);
  }
  return through === null
    ? IMPORT_TEXT.onlyPending
    : IMPORT_TEXT.dataThrough(formatDayLabel(through));
}

/**
 * @param row - A row with a Keep checkbox.
 * @param date - Its date, as shown.
 * @returns The checkbox's name, which says why there is a choice.
 */
function keepLabel(row: DraftRow, date: string): string {
  if (row.isDuplicate) {
    return IMPORT_TEXT.keepRow(date, row.description);
  }
  return row.isPending
    ? IMPORT_TEXT.usePending(date, row.description)
    : IMPORT_TEXT.keepCounted(date, row.description);
}

/**
 * What the import will do: the warnings, what each month gets, and every row (I1.7).
 * @param props - The draft and what it is shown with.
 * @param props.dialog - The categories, the accounts and the handlers.
 * @param props.draft - The draft.
 * @returns The preview.
 */
function DraftPreview(props: {
  readonly dialog: ImportDialogProps;
  readonly draft: ImportDraft;
}): ReactElement {
  const { draft, dialog } = props;
  const names = new Map(dialog.categories.map((category) => [category.id, category.name]));
  const ruleTexts = new Map(
    dialog.rules.map((rule) => [
      rule.id,
      ruleText(
        rule,
        dialog.accounts.map((each) => each.account),
      ),
    ]),
  );
  const account = dialog.accounts.find((candidate) => candidate.account.id === draft.accountId);
  const through = dataThroughAfter(draft, account?.coveredThrough ?? null);
  // It says why Import is off, so then it stays outside the part that can be closed.
  const isUnchanged = hasNoChange(draft);
  const outcome = <SecondaryText>{outcomeText(draft, through)}</SecondaryText>;
  const hasMatches = draft.rows.some((row) => row.pendingMatch !== null);
  const shown = (columns: readonly VirtualColumn[]): readonly VirtualColumn[] =>
    hasMatches ? columns : columns.filter(({ key }) => !REPLACING_COLUMNS.has(key));
  const keepBox = (row: DraftRow, date: string): ReactElement => (
    <RowCheckbox
      label={keepLabel(row, date)}
      checked={row.isIncluded}
      onChange={(isIncluded) => {
        dialog.onChooseRow(row.line, isIncluded);
      }}
      testId={householdIds.importCsv.keep(row.line)}
    />
  );
  const replaceBox = (row: DraftRow, date: string): ReactElement => (
    <RowCheckbox
      label={IMPORT_TEXT.replaceRow(date, row.description)}
      checked={row.isReplacing}
      onChange={(isReplacing) => {
        dialog.onChooseReplacing(row.line, isReplacing);
      }}
      testId={householdIds.importCsv.replace(row.line)}
    />
  );
  return (
    <>
      {warningsOf(draft, dialog.unresolved).map((warning) => (
        <WarningBanner
          key={warning.id}
          message={warning.text}
          testId={householdIds.importCsv.warning(warning.id)}
        />
      ))}
      <MissingPendingList missing={draft.missing} onChoose={dialog.onChooseClearing} />
      <DividedSection
        title={IMPORT_TEXT.summary}
        testId={householdIds.importCsv.summary}
        collapsible
      >
        <VirtualTable
          label={IMPORT_TEXT.months}
          columns={shown(MONTH_COLUMNS)}
          rowCount={draft.months.length}
          rowAt={(index) => {
            const month = draft.months[index];
            return { id: String(index), cells: month === undefined ? {} : monthTexts(month) };
          }}
          testId={householdIds.importCsv.months}
        />
        {!isUnchanged && outcome}
      </DividedSection>
      <DividedSection title={IMPORT_TEXT.transactions} testId={householdIds.importCsv.transactions}>
        <SecondaryText>
          {newProfileOf(dialog.flow) === null ? IMPORT_TEXT.signHint : MAPPING_TEXT.signHint}
        </SecondaryText>
        <VirtualTable
          label={IMPORT_TEXT.rows}
          columns={shown(ROW_COLUMNS)}
          rowCount={draft.rows.length}
          rowAt={(index) => {
            const row = draft.rows[index];
            if (row === undefined) {
              return { id: String(index), cells: {} };
            }
            const texts = rowTexts(row, names);
            const match = keepsCategory(row) ? null : row.suggestedCategory;
            const rule = match === null ? undefined : ruleTexts.get(match.ruleId);
            return {
              id: String(row.line),
              testId: householdIds.importCsv.row(row.line),
              muted: !row.isIncluded,
              cells: {
                ...texts,
                category:
                  rule === undefined ? (
                    texts.category
                  ) : (
                    <CellHint text={texts.category} tooltip={IMPORT_TEXT.chosenByRule(rule)} />
                  ),
                status: <RowMarks marks={rowMarks(row)} />,
                keep: canChoose(row) ? keepBox(row, texts.date) : null,
                replace: row.isIncluded && canReplace(row) ? replaceBox(row, texts.date) : null,
              },
            };
          }}
          testId={householdIds.importCsv.rows}
        />
      </DividedSection>
      {isUnchanged && outcome}
    </>
  );
}

/**
 * The second step: the file, the account and, once the account can take the file, the preview.
 * @param props - The dialog's properties.
 * @param props.dialog - The accounts, the categories and the handlers.
 * @param props.step - The preview step.
 * @returns The step's content.
 */
function CheckStep(props: {
  readonly dialog: ImportDialogProps;
  readonly step: PreviewStep;
}): ReactElement {
  const { step, dialog } = props;
  const draft = draftOf(step);
  return (
    <>
      {step.refused !== null && (
        <ErrorBanner message={refusalText(step.refused)} testId={householdIds.importCsv.refused} />
      )}
      <DetailList
        items={[
          { label: IMPORT_TEXT.file, value: step.file.name, testId: householdIds.importCsv.file },
          {
            label: IMPORT_TEXT.provider,
            value:
              newProfileOf(step) === null
                ? step.file.contents.profile.name
                : MAPPING_TEXT.newFormat(step.file.contents.profile.name),
            testId: householdIds.importCsv.provider,
          },
        ]}
      />
      <AccountField dialog={dialog} step={step} />
      {draft !== null && <DraftPreview dialog={dialog} draft={draft} />}
    </>
  );
}

/**
 * @param props - The dialog's properties.
 * @returns What the filled button says and does: Import in the preview, Next while matching columns,
 *   otherwise the next file, or closing the dialog once there is none.
 */
function nextButton(
  props: ImportDialogProps,
): Pick<StepDialogProps, 'nextLabel' | 'nextDisabled' | 'lastStep' | 'onNext'> {
  const { flow, waiting } = props;
  if (flow.kind === IMPORT_FLOW_KIND.preview) {
    const draft = draftOf(flow);
    return {
      nextLabel: IMPORT_TEXT.import,
      nextDisabled: draft === null || (hasNoChange(draft) && draft.relisted.length === 0),
      lastStep: true,
      onNext: props.onImport,
    };
  }
  if (flow.kind === IMPORT_FLOW_KIND.mapping) {
    return {
      nextLabel: IMPORT_TEXT.next,
      nextDisabled: false,
      lastStep: false,
      onNext: props.onFinishMapping,
    };
  }
  if (waiting > 0) {
    return {
      nextLabel: IMPORT_TEXT.nextFile,
      nextDisabled: flow.kind === IMPORT_FLOW_KIND.reading,
      lastStep: false,
      onNext: props.onNextFile,
    };
  }
  const done = flow.kind === IMPORT_FLOW_KIND.done;
  return {
    nextLabel: done ? IMPORT_TEXT.done : IMPORT_TEXT.next,
    nextDisabled: !done,
    lastStep: done,
    onNext: props.onClose,
  };
}

/**
 * The import dialog at one step of its flow. Nothing it shows is in the budget until Import.
 * @param props - The step, the budget's accounts and categories, and the handlers.
 * @returns The dialog element.
 */
export function ImportDialog(props: ImportDialogProps): ReactElement {
  const { flow } = props;
  const done = flow.kind === IMPORT_FLOW_KIND.done;
  const checking = flow.kind === IMPORT_FLOW_KIND.preview;
  const mapping = flow.kind === IMPORT_FLOW_KIND.mapping;
  const choosing = !done && !checking && !mapping;
  const finished = done && props.waiting === 0;
  return (
    // Reading keeps Close and the file button on: neither harms it, and a dialog that opens with
    // nothing to focus would leave the keyboard on the page behind it.
    <StepDialog
      title={IMPORT_TEXT.title}
      progress={newProfileOf(flow) === null ? PROGRESS[flow.kind] : MAPPING_TEXT.progressCheck}
      width="wide"
      backLabel={IMPORT_TEXT.back}
      {...nextButton(props)}
      closeLabel={finished ? null : IMPORT_TEXT.close}
      closeNote={finished ? null : IMPORT_TEXT.closeNote}
      onBack={checking || mapping ? props.onBack : null}
      busy={false}
      onClose={props.onClose}
      testId={householdIds.importCsv.dialog}
    >
      {props.waiting > 0 && (
        <div role="status" data-testid={householdIds.importCsv.waiting}>
          {IMPORT_TEXT.waiting(props.waiting)}
        </div>
      )}
      {mapping && <MappingContent step={flow} onChange={props.onChangeMapping} />}
      {checking && <CheckStep dialog={props} step={flow} />}
      {done && (
        <div role="status" data-testid={householdIds.importCsv.added}>
          {IMPORT_TEXT.added(flow.added, flow.replaced, flow.cleared)}
        </div>
      )}
      {choosing && <ChooseStep {...props} />}
    </StepDialog>
  );
}
