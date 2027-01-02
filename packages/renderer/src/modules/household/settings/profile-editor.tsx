// ------------------------------
// profile-editor.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The editor of a household's own provider profile: how to know the file and read its columns. */

import { useState, type ReactElement } from 'react';

import type { ProviderProfile } from '@folio/core';

import { householdIds } from '../test-ids.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ErrorBanner,
  FieldGroup,
  SecondaryText,
  SwitchField,
  TextField,
} from '../../../ui/fluent/index.js';
import {
  AmountFields,
  DateFields,
  DescriptionFields,
  errorOf,
  NameField,
  OtherFields,
  type FieldsProps,
} from './profile-fields.js';
import { profileForm, readProfileForm, type ProfileProblems } from './profile-form.js';
import { PROFILE_TEXT } from './settings-messages.js';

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

/**
 * The name and how the file is recognised.
 * @param props - The fields.
 * @returns The field elements.
 */
function LayoutFields(props: FieldsProps): ReactElement {
  const { form, problems, ids, onChange } = props;
  return (
    <>
      <NameField {...props} />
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
 * The editor. Saving checks every field and shows each problem under the field it is about.
 * @param props - The profile and the handlers.
 * @returns The card element.
 */
export function ProfileEditor(props: ProfileEditorProps): ReactElement {
  const ids = householdIds.settings.profile;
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
    ids,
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
