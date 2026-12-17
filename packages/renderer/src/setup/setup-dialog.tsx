// ------------------------------
// setup-dialog.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The setup dialog: one screen each for the name and modules, accounts, categories and the import
 * step, editing a draft that the launcher turns into a file.
 */

import { useState, type ReactElement } from 'react';

import {
  ACCOUNT_TYPES,
  CATEGORY_TEMPLATES,
  INCOME_CATEGORY_ID,
  MODULE,
  TEMPLATE_IDS,
  type Clock,
  type IdSource,
} from '@folio/core';

import { testIds } from '../app/test-ids.js';
import {
  ChoiceGroup,
  EditableToggleList,
  FieldGroup,
  RemovableList,
  SecondaryText,
  SelectField,
  StepDialog,
  SwitchField,
  TextField,
  ActionButton,
} from '../ui/fluent/index.js';
import {
  addDraftAccount,
  addDraftCategory,
  canGoNext,
  chooseTemplate,
  finishCurrent,
  goBack,
  goNext,
  initialDraft,
  removeDraftAccount,
  removeDraftCategory,
  renameDraftCategory,
  setCategoryEnabled,
  setModule,
  setName,
  SETUP_STEP_ID,
  stepsOf,
  type SetupDraft,
} from './setup-draft.js';
import {
  ACCOUNT_FAILURE_TEXT,
  ACCOUNT_TYPE_LABEL,
  CATEGORY_FAILURE_TEXT,
  MODULE_LABEL,
  SETUP_TEXT,
  STEP_TITLE,
  TEMPLATE_LABEL,
} from './setup-messages.js';

/** The modules the dialog offers, in order. */
const OFFERED_MODULES: readonly string[] = [MODULE.household, MODULE.networth];

/** How the person left the dialog: with Finish on the last screen, or by closing it earlier. */
export const SETUP_EXIT = {
  finish: 'finish',
  close: 'close',
} as const;

/** One way of leaving the dialog. */
export type SetupExit = (typeof SETUP_EXIT)[keyof typeof SETUP_EXIT];

/** Properties of `SetupDialog`. */
export interface SetupDialogProps {
  /** Tells the year, for the default name. */
  readonly clock: Clock;
  /** Supplies the ids of the accounts and categories entered. */
  readonly ids: IdSource;
  /** Called with everything entered when the person finishes or closes the dialog (S1.11). */
  readonly onDone: (draft: SetupDraft, exit: SetupExit) => void;
  /** True while the file is being made; the dialog's buttons are off. */
  readonly busy: boolean;
  /** Why the last attempt to make the file failed, shown in the dialog; null when it did not. */
  readonly error: string | null;
}

/**
 * The dialog that sets up a new budget: name and modules, accounts, categories and the import
 * step. Closing it at any point keeps what was entered so far.
 * @param props - The clock, the id source, the handler and the last error.
 * @returns The dialog element.
 */
export function SetupDialog(props: SetupDialogProps): ReactElement {
  const [draft, setDraft] = useState(() => initialDraft(props.clock));
  const steps = stepsOf(draft);
  const position = steps.indexOf(draft.step);
  const last = position === steps.length - 1;
  const first = position === 0;

  return (
    <StepDialog
      title={STEP_TITLE[draft.step]}
      progress={SETUP_TEXT.stepOf(position + 1, steps.length)}
      backLabel={SETUP_TEXT.back}
      nextLabel={last ? SETUP_TEXT.finish : SETUP_TEXT.next}
      closeLabel={SETUP_TEXT.close}
      onBack={
        first
          ? null
          : () => {
              setDraft(goBack);
            }
      }
      nextDisabled={!canGoNext(draft) && !last}
      onNext={() => {
        if (last) {
          props.onDone(finishCurrent(draft), SETUP_EXIT.finish);
        } else {
          setDraft(goNext);
        }
      }}
      onClose={() => {
        props.onDone(draft, SETUP_EXIT.close);
      }}
      busy={props.busy}
      testId={testIds.setup.dialog}
    >
      {draft.step === SETUP_STEP_ID.basics && <BasicsStep draft={draft} onChange={setDraft} />}
      {draft.step === SETUP_STEP_ID.accounts && (
        <AccountsStep draft={draft} ids={props.ids} onChange={setDraft} />
      )}
      {draft.step === SETUP_STEP_ID.categories && (
        <CategoriesStep draft={draft} ids={props.ids} onChange={setDraft} />
      )}
      {draft.step === SETUP_STEP_ID.import && (
        <SecondaryText>{SETUP_TEXT.importDisabled}</SecondaryText>
      )}
      {props.error !== null && (
        <div role="alert" data-testid={testIds.setup.error}>
          {props.error}
        </div>
      )}
    </StepDialog>
  );
}

interface StepProps {
  readonly draft: SetupDraft;
  readonly onChange: (next: SetupDraft) => void;
}

/**
 * @param props - The draft and the handler.
 * @returns The name and the modules.
 */
function BasicsStep(props: StepProps): ReactElement {
  const { draft, onChange } = props;
  return (
    <>
      <TextField
        label={SETUP_TEXT.name}
        value={draft.name}
        onChange={(name) => {
          onChange(setName(draft, name));
        }}
        testId={testIds.setup.name}
      />
      <FieldGroup label={SETUP_TEXT.modules}>
        {OFFERED_MODULES.map((module) => (
          <SwitchField
            key={module}
            label={MODULE_LABEL[module] ?? module}
            checked={draft.modules.includes(module)}
            onChange={(on) => {
              onChange(setModule(draft, module, on));
            }}
            testId={testIds.setup.module(module)}
          />
        ))}
      </FieldGroup>
    </>
  );
}

const ANALYSIS_CHOICE = { unset: 'unset', yes: 'yes', no: 'no' } as const;
type AnalysisChoice = (typeof ANALYSIS_CHOICE)[keyof typeof ANALYSIS_CHOICE];
const ANALYSIS_VALUE: Readonly<Record<AnalysisChoice, boolean | null>> = {
  unset: null,
  yes: true,
  no: false,
};
const ANALYSIS_LABEL: Readonly<Record<AnalysisChoice, string>> = {
  unset: SETUP_TEXT.analysisNotChosen,
  yes: SETUP_TEXT.analysisYes,
  no: SETUP_TEXT.analysisNo,
};

/**
 * @param props - The draft, the id source and the handler.
 * @returns The accounts entered and a form to add another.
 */
function AccountsStep(props: StepProps & { readonly ids: IdSource }): ReactElement {
  const { draft, onChange } = props;
  const [name, setNameText] = useState('');
  const [provider, setProvider] = useState('');
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number]>('chequing');
  const [balance, setBalance] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisChoice>(ANALYSIS_CHOICE.unset);
  const [error, setError] = useState<string | undefined>(undefined);

  const add = (): void => {
    const added = addDraftAccount(
      draft,
      {
        name,
        type,
        provider,
        balanceText: balance,
        includeInAnalysis: ANALYSIS_VALUE[analysis],
      },
      props.ids,
    );
    if (!added.ok) {
      setError(ACCOUNT_FAILURE_TEXT[added.error]);
      return;
    }
    onChange(added.value);
    setError(undefined);
    setNameText('');
    setProvider('');
    setBalance('');
    setAnalysis(ANALYSIS_CHOICE.unset);
  };

  return (
    <>
      {draft.accounts.length === 0 ? (
        <SecondaryText>{SETUP_TEXT.accountsEmpty}</SecondaryText>
      ) : (
        <RemovableList
          label={SETUP_TEXT.accountsList}
          testId={testIds.setup.accounts}
          items={draft.accounts.map((account) => ({
            id: account.id,
            text: `${account.name} (${ACCOUNT_TYPE_LABEL[account.type]})`,
            removeLabel: SETUP_TEXT.removeNamed(account.name),
            removeTestId: testIds.setup.accountRemove(account.id),
            onRemove: () => {
              onChange(removeDraftAccount(draft, account.id));
            },
          }))}
        />
      )}
      <TextField
        label={SETUP_TEXT.accountName}
        value={name}
        onChange={setNameText}
        onEnter={add}
        error={error}
        testId={testIds.setup.accountName}
      />
      <TextField
        label={SETUP_TEXT.accountProvider}
        value={provider}
        onChange={setProvider}
        onEnter={add}
        testId={testIds.setup.accountProvider}
      />
      <SelectField
        label={SETUP_TEXT.accountType}
        options={ACCOUNT_TYPES.map((value) => ({ value, label: ACCOUNT_TYPE_LABEL[value] }))}
        value={type}
        onChange={setType}
        testId={testIds.setup.accountType}
      />
      <TextField
        label={SETUP_TEXT.accountBalance}
        hint={SETUP_TEXT.accountBalanceHint}
        value={balance}
        inputMode="decimal"
        onChange={setBalance}
        onEnter={add}
        testId={testIds.setup.accountBalance}
      />
      {type === 'other' && (
        <ChoiceGroup
          label={SETUP_TEXT.accountAnalysis}
          choices={(Object.keys(ANALYSIS_CHOICE) as AnalysisChoice[]).map((value) => ({
            value,
            label: ANALYSIS_LABEL[value],
            testId: testIds.setup.accountAnalysisOption(value),
          }))}
          value={analysis}
          onChange={setAnalysis}
          testId={testIds.setup.accountAnalysis}
        />
      )}
      <div>
        <ActionButton label={SETUP_TEXT.add} testId={testIds.setup.accountAdd} onClick={add} />
      </div>
    </>
  );
}

/**
 * @param props - The draft, the id source and the handler.
 * @returns The template choice and the categories to review.
 */
function CategoriesStep(props: StepProps & { readonly ids: IdSource }): ReactElement {
  const { draft, onChange } = props;
  const [name, setNameText] = useState('');
  const [parent, setParent] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const mains = draft.categories.filter((category) => category.parentId === null);

  const add = (): void => {
    const parentId = mains.find((category) => category.id === parent)?.id ?? null;
    const added = addDraftCategory(draft, name, parentId, props.ids);
    if (!added.ok) {
      setError(CATEGORY_FAILURE_TEXT[added.error]);
      return;
    }
    onChange(added.value);
    setError(undefined);
    setNameText('');
  };

  return (
    <>
      <ChoiceGroup
        label={SETUP_TEXT.templateLabel}
        choices={TEMPLATE_IDS.map((template) => ({
          value: template,
          label: `${TEMPLATE_LABEL[template]}: ${CATEGORY_TEMPLATES[template].description}`,
          testId: testIds.setup.templateOption(template),
        }))}
        value={draft.template}
        onChange={(template) => {
          onChange(chooseTemplate(draft, template, props.ids));
        }}
        testId={testIds.setup.template}
      />
      {draft.template === null ? (
        <SecondaryText>{SETUP_TEXT.noTemplate}</SecondaryText>
      ) : (
        <>
          <EditableToggleList
            label={SETUP_TEXT.categoriesList}
            testId={testIds.setup.categories}
            items={draft.categories.map((category) => ({
              id: category.id,
              name: category.name,
              on: category.enabled,
              locked: category.id === INCOME_CATEGORY_ID,
              indented: category.parentId !== null,
              toggleLabel: SETUP_TEXT.useCategory(category.name),
              nameLabel: SETUP_TEXT.categoryNameOf(category.name),
              removeLabel: SETUP_TEXT.removeNamed(category.name),
              toggleTestId: testIds.setup.categoryToggle(category.id),
              nameTestId: testIds.setup.categoryName(category.id),
              removeTestId: testIds.setup.categoryRemove(category.id),
              onToggle: (on) => {
                onChange(setCategoryEnabled(draft, category.id, on));
              },
              onRename: (renamed) => {
                onChange(renameDraftCategory(draft, category.id, renamed));
              },
              onRemove: () => {
                onChange(removeDraftCategory(draft, category.id));
              },
            }))}
          />
          <TextField
            label={SETUP_TEXT.categoryName}
            value={name}
            onChange={setNameText}
            onEnter={add}
            error={error}
            testId={testIds.setup.newCategoryName}
          />
          <SelectField
            label={SETUP_TEXT.categoryParent}
            options={[
              { value: '', label: SETUP_TEXT.noParent },
              ...mains.map((category) => ({ value: category.id, label: category.name })),
            ]}
            value={parent}
            onChange={setParent}
            testId={testIds.setup.newCategoryParent}
          />
          <div>
            <ActionButton
              label={SETUP_TEXT.add}
              testId={testIds.setup.newCategoryAdd}
              onClick={add}
            />
          </div>
        </>
      )}
    </>
  );
}
