// ------------------------------
// profile-detail.tsx
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** One provider profile's detail view: what it reads, and the buttons to copy, edit or delete it. */

import { useState, type ReactElement } from 'react';

import { isOwnProfile, type ProviderProfile } from '@folio/core';

import { testIds } from '../../../app/test-ids.js';
import {
  ActionButton,
  ButtonRow,
  Card,
  ConfirmDialog,
  DetailList,
  ErrorBanner,
} from '../../../ui/fluent/index.js';
import { profileItems } from './profile-text.js';
import { PROFILE_TEXT } from './settings-messages.js';

/** Properties of `ProfileDetail`. */
export interface ProfileDetailProps {
  readonly profile: ProviderProfile;
  /** How many accounts use it, which the delete confirmation says. */
  readonly accountCount: number;
  readonly onBack: () => void;
  readonly onCopy: () => void;
  readonly onEdit: () => void;
  /** Deletes the profile; returns why it was refused, or null. */
  readonly onDelete: () => string | null;
}

/**
 * One profile. A built-in one can only be copied.
 * @param props - The profile and the handlers.
 * @returns The card element.
 */
export function ProfileDetail(props: ProfileDetailProps): ReactElement {
  const { profile, accountCount } = props;
  const ids = testIds.settings.profile;
  const [failure, setFailure] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  return (
    <Card
      title={profile.name}
      aside={{
        text: isOwnProfile(profile) ? PROFILE_TEXT.sourceOwn : PROFILE_TEXT.builtIn,
        testId: ids.source,
      }}
    >
      <div>
        <ActionButton
          label={PROFILE_TEXT.back}
          emphasis="subtle"
          icon="back"
          onClick={props.onBack}
          testId={ids.back}
          autoFocus
        />
      </div>
      {failure !== null && <ErrorBanner message={failure} testId={ids.error} />}
      <DetailList items={profileItems(profile)} />
      <ButtonRow>
        <ActionButton
          label={PROFILE_TEXT.copy}
          icon="copy"
          onClick={props.onCopy}
          testId={ids.copy}
        />
        {isOwnProfile(profile) && (
          <>
            <ActionButton
              label={PROFILE_TEXT.edit}
              icon="edit"
              onClick={props.onEdit}
              testId={ids.edit}
            />
            <ActionButton
              label={PROFILE_TEXT.delete}
              kind="delete"
              onClick={() => {
                setConfirming(true);
              }}
              testId={ids.delete}
            />
          </>
        )}
      </ButtonRow>
      <ConfirmDialog
        open={confirming}
        title={PROFILE_TEXT.deleteTitle}
        message={
          accountCount === 0 ? PROFILE_TEXT.deleteUnused : PROFILE_TEXT.deleteUsed(accountCount)
        }
        confirmLabel={PROFILE_TEXT.deleteConfirm}
        cancelLabel={PROFILE_TEXT.cancel}
        confirmKind="delete"
        onConfirm={() => {
          setConfirming(false);
          setFailure(props.onDelete());
        }}
        onCancel={() => {
          setConfirming(false);
        }}
        testId={testIds.dialog.deleteProfile}
      />
    </Card>
  );
}
