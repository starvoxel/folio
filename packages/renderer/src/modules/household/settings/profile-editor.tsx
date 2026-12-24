// ------------------------------
// profile-editor.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The editor of a household's own provider profile: how to know the file and read its columns. */

import { useState, type ReactElement } from 'react';

import {
  AMOUNT_KIND,
  DATE_FORMAT,
  MONEY_OUT_SIGN,
  type DateFormat,
  type ProviderProfile,
} from '@folio/core';

import { testIds } from '../../../app/test-ids.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ErrorBanner,
  FieldGrid,
  FieldGroup,
  SecondaryText,
  SelectField,
  SwitchField,
  TextField,
  type SelectOption,
} from '../../../ui/fluent/index.js';
import {
  DATE_KIND,
  formColumns,
  profileForm,
  readProfileForm,
  type ColumnField,
  type ProfileForm,
  type ProfileProblems,
} from './profile-form.js';
import {
  AMOUNT_KIND_LABEL,
  DATE_KIND_LABEL,
  MONEY_OUT_LABEL,
  PROFILE_PROBLEM_TEXT,
  PROFILE_TEXT,
} from './settings-messages.js';

/** Why a profile was not saved: fields to correct, or a message. Null once it is saved. */
export type SaveOutcome =
  { readonly problems: ProfileProblems } | { readonly message: string } | null;

/** Properties of `ProfileEditor`. */
export interface ProfileEditorProps {
  /** The profile to start from: the household's own, or a copy not saved yet. */
  readonly profile: ProviderProfile;
  /** How many accounts use the built-in profile it was copied from. */
  readonly originalAccountCount: number;
  /** Saves the profile; `takesAccounts` moves those accounts to it. */
  readonly onSave: (profile: ProviderProfile, takesAccounts: boolean) => SaveOutcome;
  readonly onCancel: () => void;
}

/** What each group of fields is given. */
interface FieldsProps {
  readonly form: ProfileForm;
  readonly problems: ProfileProblems;
  readonly onChange: (changes: Partial<ProfileForm>) => void;
}

const DATE_FORMATS: readonly SelectOption<DateFormat>[] = Object.values(DATE_FORMAT).map(
  (format) => ({ value: format, label: format }),
);

/**
 * @param labels - The label of each choice.
 * @param values - The choices, in the order shown.
 * @returns The options of a drop-down.
 */
function optionsOf<Value extends string>(
  labels: Readonly<Record<Value, string>>,
  values: readonly Value[],
): readonly SelectOption<Value>[] {
  return values.map((value) => ({ value, label: labels[value] }));
}

/**
 * @param problems - Every field's problem.
 * @param field - One field.
 * @returns What its error line says, if anything.
 */
function errorOf(problems: ProfileProblems, field: keyof ProfileForm): string | undefined {
  const problem = problems[field];
  return problem === undefined ? undefined : PROFILE_PROBLEM_TEXT[problem];
}

/**
 * A drop-down of the file's columns.
 * @param props - The fields, the one this is, its label and whether it can be left out.
 * @returns The field element.
 */
function ColumnSelect(
  props: FieldsProps & {
    readonly field: ColumnField;
    readonly label: string;
    readonly optional?: boolean;
  },
): ReactElement {
  const { form, field } = props;
  const none = props.optional === true ? [{ value: '', label: PROFILE_TEXT.notInFile }] : [];
  return (
    <SelectField
      label={props.label}
      options={[...none, ...formColumns(form).map((name) => ({ value: name, label: name }))]}
      value={form[field]}
      placeholder={PROFILE_TEXT.chooseColumn}
      onChange={(name) => {
        props.onChange({ [field]: name });
      }}
      error={errorOf(props.problems, field)}
      testId={testIds.settings.profile.field(field)}
    />
  );
}

/**
 * The name and how the file is recognised.
 * @param props - The fields.
 * @returns The field elements.
 */
function LayoutFields(props: FieldsProps): ReactElement {
  const { form, problems, onChange } = props;
  const ids = testIds.settings.profile;
  return (
    <>
      <TextField
        label={PROFILE_TEXT.name}
        value={form.name}
        onChange={(name) => {
          onChange({ name });
        }}
        error={errorOf(problems, 'name')}
        testId={ids.field('name')}
        autoFocus
      />
      <TextField
        label={PROFILE_TEXT.columnNames}
        hint={PROFILE_TEXT.columnNamesHint}
        value={form.columnNames}
        onChange={(columnNames) => {
          onChange({ columnNames });
        }}
        error={errorOf(problems, 'columnNames')}
        testId={ids.field('columnNames')}
      />
      <SwitchField
        label={PROFILE_TEXT.hasHeaderRow}
        checked={form.hasHeaderRow}
        onChange={(hasHeaderRow) => {
          onChange({ hasHeaderRow });
        }}
        testId={ids.field('hasHeaderRow')}
      />
      {form.hasHeaderRow && (
        <TextField
          label={PROFILE_TEXT.firstLineMarker}
          hint={PROFILE_TEXT.firstLineMarkerHint}
          value={form.firstLineMarker}
          onChange={(firstLineMarker) => {
            onChange({ firstLineMarker });
          }}
          testId={ids.field('firstLineMarker')}
        />
      )}
    </>
  );
}

/**
 * Which columns give the date.
 * @param props - The fields.
 * @returns The group element.
 */
function DateFields(props: FieldsProps): ReactElement {
  const { form, onChange } = props;
  const ids = testIds.settings.profile;
  return (
    <FieldGroup label={PROFILE_TEXT.date}>
      <FieldGrid>
        <SelectField
          label={PROFILE_TEXT.dateKind}
          options={optionsOf(DATE_KIND_LABEL, [DATE_KIND.single, DATE_KIND.split])}
          value={form.dateKind}
          onChange={(dateKind) => {
            onChange({ dateKind });
          }}
          testId={ids.field('dateKind')}
        />
        {form.dateKind === DATE_KIND.single ? (
          <>
            <ColumnSelect {...props} field="dateColumn" label={PROFILE_TEXT.dateColumn} />
            <SelectField
              label={PROFILE_TEXT.dateFormat}
              options={DATE_FORMATS}
              value={form.dateFormat}
              onChange={(dateFormat) => {
                onChange({ dateFormat });
              }}
              testId={ids.field('dateFormat')}
            />
          </>
        ) : (
          <>
            <ColumnSelect {...props} field="yearColumn" label={PROFILE_TEXT.yearColumn} />
            <ColumnSelect {...props} field="monthColumn" label={PROFILE_TEXT.monthColumn} />
            <ColumnSelect {...props} field="dayColumn" label={PROFILE_TEXT.dayColumn} />
          </>
        )}
      </FieldGrid>
    </FieldGroup>
  );
}

/**
 * Which columns the description is joined from.
 * @param props - The fields.
 * @returns The group element.
 */
function DescriptionFields(props: FieldsProps): ReactElement {
  const { form } = props;
  const ids = testIds.settings.profile;
  const columns = formColumns(form);
  const error = errorOf(props.problems, 'descriptionColumns');
  return (
    <FieldGroup label={PROFILE_TEXT.description}>
      <SecondaryText>
        {columns.length === 0 ? PROFILE_TEXT.noColumns : PROFILE_TEXT.descriptionNote}
      </SecondaryText>
      {error !== undefined && (
        <ErrorBanner message={error} testId={ids.field('descriptionColumns')} />
      )}
      <FieldGrid>
        {columns.map((column, index) => (
          <SwitchField
            key={column}
            label={column}
            checked={form.descriptionColumns.includes(column)}
            onChange={(isOn) => {
              props.onChange({
                descriptionColumns: columns.filter((name) =>
                  name === column ? isOn : form.descriptionColumns.includes(name),
                ),
              });
            }}
            testId={ids.descriptionColumn(index)}
          />
        ))}
      </FieldGrid>
    </FieldGroup>
  );
}

/**
 * Which columns give the amount.
 * @param props - The fields.
 * @returns The group element.
 */
function AmountFields(props: FieldsProps): ReactElement {
  const { form, onChange } = props;
  const ids = testIds.settings.profile;
  return (
    <FieldGroup label={PROFILE_TEXT.amount}>
      <FieldGrid>
        <SelectField
          label={PROFILE_TEXT.amountKind}
          options={optionsOf(AMOUNT_KIND_LABEL, [AMOUNT_KIND.signed, AMOUNT_KIND.debitCredit])}
          value={form.amountKind}
          onChange={(amountKind) => {
            onChange({ amountKind });
          }}
          testId={ids.field('amountKind')}
        />
        {form.amountKind === AMOUNT_KIND.signed ? (
          <>
            <ColumnSelect {...props} field="amountColumn" label={PROFILE_TEXT.amountColumn} />
            <SelectField
              label={PROFILE_TEXT.moneyOut}
              options={optionsOf(MONEY_OUT_LABEL, [
                MONEY_OUT_SIGN.negative,
                MONEY_OUT_SIGN.positive,
              ])}
              value={form.moneyOut}
              onChange={(moneyOut) => {
                onChange({ moneyOut });
              }}
              testId={ids.field('moneyOut')}
            />
          </>
        ) : (
          <>
            <ColumnSelect {...props} field="debitColumn" label={PROFILE_TEXT.debitColumn} />
            <ColumnSelect {...props} field="creditColumn" label={PROFILE_TEXT.creditColumn} />
          </>
        )}
      </FieldGrid>
    </FieldGroup>
  );
}

/**
 * The columns a file may leave out.
 * @param props - The fields.
 * @returns The group element.
 */
function OtherFields(props: FieldsProps): ReactElement {
  const { form } = props;
  return (
    <FieldGroup label={PROFILE_TEXT.others}>
      <FieldGrid>
        <ColumnSelect
          {...props}
          field="balanceColumn"
          label={PROFILE_TEXT.balanceColumn}
          optional
        />
        <ColumnSelect
          {...props}
          field="currencyColumn"
          label={PROFILE_TEXT.currencyColumn}
          optional
        />
        <ColumnSelect
          {...props}
          field="pendingColumn"
          label={PROFILE_TEXT.pendingColumn}
          optional
        />
        {form.pendingColumn !== '' && (
          <TextField
            label={PROFILE_TEXT.pendingValues}
            hint={PROFILE_TEXT.pendingValuesHint}
            value={form.pendingValues}
            onChange={(pendingValues) => {
              props.onChange({ pendingValues });
            }}
            error={errorOf(props.problems, 'pendingValues')}
            testId={testIds.settings.profile.field('pendingValues')}
          />
        )}
      </FieldGrid>
    </FieldGroup>
  );
}

/**
 * The editor. Saving checks every field and shows each problem under the field it is about.
 * @param props - The profile and the handlers.
 * @returns The card element.
 */
export function ProfileEditor(props: ProfileEditorProps): ReactElement {
  const ids = testIds.settings.profile;
  const [form, setForm] = useState(() => profileForm(props.profile));
  const [problems, setProblems] = useState<ProfileProblems>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [takesAccounts, setTakesAccounts] = useState(false);
  const save = (): void => {
    const read = readProfileForm(form);
    if (!read.ok) {
      setFailure(null);
      setProblems(read.error);
      return;
    }
    const { id, version, copiedFrom } = props.profile;
    const outcome = props.onSave(
      { id, version, ...(copiedFrom !== undefined && { copiedFrom }), ...read.value },
      takesAccounts,
    );
    if (outcome !== null) {
      setProblems('problems' in outcome ? outcome.problems : {});
      setFailure('message' in outcome ? outcome.message : null);
    }
  };
  const hasProblems = Object.keys(problems).length > 0;
  const fields: FieldsProps = {
    form,
    problems,
    onChange: (changes) => {
      setForm((before) => ({ ...before, ...changes }));
    },
  };
  return (
    <Card title={PROFILE_TEXT.editTitle}>
      {failure !== null && <ErrorBanner message={failure} testId={ids.error} />}
      <LayoutFields {...fields} />
      <DateFields {...fields} />
      <DescriptionFields {...fields} />
      <AmountFields {...fields} />
      <OtherFields {...fields} />
      {props.originalAccountCount > 0 && (
        <FieldGroup label={PROFILE_TEXT.accounts}>
          <SwitchField
            label={PROFILE_TEXT.takesAccounts(props.originalAccountCount)}
            checked={takesAccounts}
            onChange={setTakesAccounts}
            testId={ids.takesAccounts}
          />
          <SecondaryText>{PROFILE_TEXT.takesAccountsNote}</SecondaryText>
        </FieldGroup>
      )}
      {/* The fields can be out of view, so the buttons say why nothing was saved. */}
      <div role="status" data-testid={ids.notSaved}>
        {hasProblems && <SecondaryText>{PROFILE_TEXT.notSaved}</SecondaryText>}
      </div>
      <ButtonRow>
        <ActionButton label={PROFILE_TEXT.save} kind="save" onClick={save} testId={ids.save} />
        <ActionButton
          label={PROFILE_TEXT.cancel}
          kind="cancel"
          onClick={props.onCancel}
          testId={ids.cancel}
        />
      </ButtonRow>
    </Card>
  );
}
