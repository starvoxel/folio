// ------------------------------
// setup-dialog.tsx
//
// Author: Starvoxel AI Agent - 2026-12-16
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The setup dialog: its own screens for the name and modules, accounts and the import, and those
 * the modules add, editing a draft that the launcher turns into a file.
 */

import { useState, type ReactElement } from 'react';

import type { IdSource, YearMonth } from '@folio/core';

import { testIds } from '../app/test-ids.js';
import { ActionButton, ErrorBanner, SecondaryText, StepDialog } from '../ui/fluent/index.js';
import {
  canGoNext,
  finishCurrent,
  goBack,
  goNext,
  initialDraft,
  ownStepOf,
  SETUP_STEP_ID,
  stepsOf,
  type SetupDraft,
} from './setup-draft.js';
import { SETUP_EXIT, type SetupExit } from './setup-flow.js';
import { SETUP_TEXT, STEP_TITLE } from './setup-messages.js';
import { AccountsStep } from './steps/accounts-step.js';
import { BasicsStep } from './steps/basics-step.js';
import { UI_REGISTRY } from '../ui-startup.js';

/** Properties of `SetupDialog`. */
export interface SetupDialogProps {
  /** The month the top bar shows; its year names the budget. */
  readonly month: YearMonth;
  /** Supplies the ids of what is entered. */
  readonly ids: IdSource;
  /** Called with everything entered when the person finishes or closes the dialog (S1.11). */
  readonly onDone: (draft: SetupDraft, exit: SetupExit) => void;
  /** True while the file is being made; the dialog's buttons are off. */
  readonly busy: boolean;
  /** Why the last attempt to make the file failed, shown in the dialog; null when it did not. */
  readonly error: string | null;
}

/**
 * The dialog that sets up a new budget: name and modules, accounts, the modules' own
 * screens and the import step. Closing it at any point keeps what was entered so far.
 * @param props - The month, the id source, the handler and the last error.
 * @returns The dialog element.
 */
export function SetupDialog(props: SetupDialogProps): ReactElement {
  const [draft, setDraft] = useState(() => initialDraft(props.month, UI_REGISTRY));
  const steps = stepsOf(draft, UI_REGISTRY);
  const own = ownStepOf(draft);
  const added = UI_REGISTRY.steps.find((step) => step.id === draft.step);
  const AddedScreen = added?.component;
  const position = steps.indexOf(draft.step);
  const last = position === steps.length - 1;
  const first = position === 0;

  return (
    <StepDialog
      title={own === undefined ? (added?.title ?? '') : STEP_TITLE[own]}
      progress={SETUP_TEXT.stepOf(position + 1, steps.length)}
      backLabel={SETUP_TEXT.back}
      nextLabel={last ? SETUP_TEXT.finish : SETUP_TEXT.next}
      lastStep={last}
      closeLabel={SETUP_TEXT.close}
      closeNote={SETUP_TEXT.closeNote}
      onBack={
        first
          ? null
          : () => {
              setDraft((before) => goBack(before, UI_REGISTRY));
            }
      }
      nextDisabled={!canGoNext(draft, UI_REGISTRY) && !last}
      onNext={() => {
        if (last) {
          props.onDone(finishCurrent(draft), SETUP_EXIT.finish);
        } else {
          setDraft((before) => goNext(before, UI_REGISTRY));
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
      {AddedScreen !== undefined && (
        <AddedScreen draft={draft} ids={props.ids} onChange={setDraft} />
      )}
      {draft.step === SETUP_STEP_ID.import && (
        <>
          <SecondaryText>{SETUP_TEXT.importNote}</SecondaryText>
          <div>
            <ActionButton
              label={SETUP_TEXT.importNow}
              icon="import"
              onClick={() => {
                props.onDone(finishCurrent(draft), SETUP_EXIT.import);
              }}
              disabled={props.busy}
              testId={testIds.setup.importNow}
            />
          </div>
        </>
      )}
      {props.error !== null && <ErrorBanner message={props.error} testId={testIds.setup.error} />}
    </StepDialog>
  );
}
