// ------------------------------
// profile-fields.tsx
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The fields that say which column of a bank's file holds what, shared by the profile editor in
 * Settings and the import dialog's step for a file Folio does not know (I1.4).
 */

import type { ReactElement } from 'react';

import { AMOUNT_KIND, DATE_FORMAT, MONEY_OUT_SIGN, type DateFormat } from '@folio/core';

import type { ProfileFieldIds } from '../../../app/test-ids.js';
import {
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

/** What each group of fields is given. */
export interface FieldsProps {
  readonly form: ProfileForm;
  readonly problems: ProfileProblems;
  /** The test ids of the screen the fields are on. */
  readonly ids: ProfileFieldIds;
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
export function errorOf(problems: ProfileProblems, field: keyof ProfileForm): string | undefined {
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
      testId={props.ids.field(field)}
    />
  );
}

/**
 * The profile's name.
 * @param props - The fields, and what the name is for when it needs saying.
 * @returns The field element.
 */
export function NameField(props: FieldsProps & { readonly hint?: string }): ReactElement {
  return (
    <TextField
      label={PROFILE_TEXT.name}
      hint={props.hint}
      value={props.form.name}
      onChange={(name) => {
        props.onChange({ name });
      }}
      error={errorOf(props.problems, 'name')}
      testId={props.ids.field('name')}
      autoFocus
    />
  );
}

/**
 * Which columns give the date.
 * @param props - The fields.
 * @returns The group element.
 */
export function DateFields(props: FieldsProps): ReactElement {
  const { form, onChange, ids } = props;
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
export function DescriptionFields(props: FieldsProps): ReactElement {
  const { form, ids } = props;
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
export function AmountFields(props: FieldsProps): ReactElement {
  const { form, onChange, ids } = props;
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
export function OtherFields(props: FieldsProps): ReactElement {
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
          field="merchantCategoryColumn"
          label={PROFILE_TEXT.merchantCategoryColumn}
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
            testId={props.ids.field('pendingValues')}
          />
        )}
      </FieldGrid>
    </FieldGroup>
  );
}
