// ------------------------------
// profiles-section.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The provider profiles in Settings (I1.18): the list, one profile's detail view, and the editor of
 * the household's own.
 */

import { useEffect, useRef, useState, type ReactElement } from 'react';

import {
  accountsUsing,
  copyProfile,
  originOf,
  PREFERENCE_COMMAND,
  PREFERENCE_FAILURE,
  profilesOf,
  type ProviderProfile,
} from '@folio/core';

import { householdIds } from '../test-ids.js';
import {
  Card,
  DataTable,
  SecondaryText,
  type DataColumn,
  type DataRow,
} from '../../../ui/fluent/index.js';
import { ProfileDetail } from './profile-detail.js';
import { ProfileEditor, type SaveOutcome } from './profile-editor.js';
import { PROFILE_PROBLEM } from './profile-form.js';
import { copyName, profileSource } from './profile-text.js';
import { PROFILE_TEXT, settingsRefusalText } from './settings-messages.js';
import type { BudgetSectionProps } from '../../../settings/settings-section.js';

const COLUMNS: readonly DataColumn[] = [
  { key: 'name', title: PROFILE_TEXT.columnName },
  { key: 'source', title: PROFILE_TEXT.columnSource },
  { key: 'accounts', title: PROFILE_TEXT.columnAccounts },
];

/**
 * The list of profiles, or the one that is open. A copy is kept only once it is saved.
 * @param props - The open budget and its command handler.
 * @returns The card element.
 */
export function ProfilesSection(props: BudgetSectionProps): ReactElement {
  const { model, onCommand } = props;
  const [openId, setOpenId] = useState<string | null>(null);
  const [lastOpened, setLastOpened] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProviderProfile | null>(null);
  const [focusList, setFocusList] = useState(false);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const profiles = profilesOf(model.householdPreferences);
  // An undo can take away the profile that is open; the list shows then.
  const open = profiles.find((profile) => profile.id === openId);

  // After a delete the row that opened the profile is gone, so the list's title takes focus.
  useEffect(() => {
    if (focusList) {
      listHeading.current?.focus();
      setFocusList(false);
    }
  }, [focusList]);

  const save = (profile: ProviderProfile, takesAccounts: boolean): SaveOutcome => {
    const refused = onCommand({
      kind: PREFERENCE_COMMAND.saveProviderProfile,
      profile,
      ...(takesAccounts && { takesAccountsOf: originOf(profile) }),
    });
    if (refused === null) {
      setEditing(null);
      setOpenId(profile.id);
      return null;
    }
    return refused.code === PREFERENCE_FAILURE.profileNameTaken
      ? { problems: { name: PROFILE_PROBLEM.nameTaken } }
      : { message: settingsRefusalText(refused) };
  };

  if (editing !== null) {
    const original = profiles.find((profile) => profile.id === editing.copiedFrom);
    return (
      <ProfileEditor
        key={editing.id}
        profile={editing}
        originalAccountCount={original === undefined ? 0 : accountsUsing(model, original).length}
        onSave={save}
        onCancel={() => {
          setEditing(null);
        }}
      />
    );
  }
  if (open !== undefined) {
    return (
      <ProfileDetail
        key={open.id}
        profile={open}
        accountCount={accountsUsing(model, open).length}
        onBack={() => {
          setLastOpened(open.id);
          setOpenId(null);
        }}
        onCopy={() => {
          const names = profiles.map((profile) => profile.name);
          setEditing(copyProfile(open, copyName(open.name, names), props.ids));
        }}
        onEdit={() => {
          setEditing(open);
        }}
        onDelete={() => {
          const refused = onCommand({
            kind: PREFERENCE_COMMAND.deleteProviderProfile,
            id: open.id,
          });
          if (refused !== null) {
            return settingsRefusalText(refused);
          }
          setOpenId(null);
          setLastOpened(null);
          setFocusList(true);
          return null;
        }}
      />
    );
  }
  const rows = profiles.map((profile): DataRow => ({
    id: profile.id,
    cells: {
      name: profile.name,
      source: profileSource(profile),
      accounts: String(accountsUsing(model, profile).length),
    },
    openLabel: PROFILE_TEXT.open(profile.name),
    openTestId: householdIds.settings.profile.row(profile.id),
    onOpen: () => {
      setOpenId(profile.id);
    },
    focused: profile.id === lastOpened,
  }));
  return (
    <Card title={PROFILE_TEXT.title} headingRef={listHeading}>
      <SecondaryText>{PROFILE_TEXT.note}</SecondaryText>
      <DataTable
        label={PROFILE_TEXT.title}
        columns={COLUMNS}
        rows={rows}
        testId={householdIds.settings.profile.list}
      />
    </Card>
  );
}
