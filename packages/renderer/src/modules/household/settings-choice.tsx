// ------------------------------
// settings-choice.tsx
//
// Author: Starvoxel AI Agent - 2027-01-01
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/** The card that gives an account the household settings it lacks. */

import { useState, type ReactElement } from 'react';

import { accountDefaults, COMMAND_KIND, type HouseholdAccountInput } from '@folio/core';

import { testIds } from '../../app/test-ids.js';
import type { AccountCardProps } from '../../module-host/ui-module-host.js';
import { ActionButton, ButtonRow, Card } from '../../ui/fluent/index.js';
import { AnalysisChoices } from './account-fields.js';
import { householdSettingsOf } from './account-settings.js';
import { HOUSEHOLD_TEXT } from './messages.js';

/**
 * Asks for the settings of an account that has none, because it was added while the module was not
 * active. It starts from the type's defaults.
 * @param props - The budget, the account and the handler.
 * @returns The card, or nothing for an account that has settings or is archived.
 */
export function SettingsChoice(props: AccountCardProps): ReactElement | null {
  const { account, model } = props;
  const [chosen, setChosen] = useState<HouseholdAccountInput>(accountDefaults(account.type) ?? {});
  const [error, setError] = useState<string | undefined>(undefined);
  if (props.isArchived || householdSettingsOf(model, account.id) !== null) {
    return null;
  }
  const ids = testIds.accounts.detail.choice;
  const save = (): void => {
    if (chosen.includeInAnalysis === undefined) {
      setError(HOUSEHOLD_TEXT.analysisMissing);
      return;
    }
    props.onCommand({
      kind: COMMAND_KIND.updateAccount,
      id: account.id,
      changes: { household: chosen },
    });
  };
  return (
    <Card title={HOUSEHOLD_TEXT.needsChoice}>
      <AnalysisChoices
        household={chosen}
        onChange={(next) => {
          setChosen(next);
          setError(undefined);
        }}
        error={error}
        testIds={ids}
      />
      <ButtonRow>
        <ActionButton
          label={HOUSEHOLD_TEXT.saveChoice}
          kind="save"
          onClick={save}
          testId={ids.save}
        />
      </ButtonRow>
    </Card>
  );
}
