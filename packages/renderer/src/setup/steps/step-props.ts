// ------------------------------
// step-props.ts
//
// Author: Starvoxel AI Agent - 2026-12-18
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The properties every setup screen takes: the draft and the handler that replaces it.
 */

import type { IdSource } from '@folio/core';

import type { StateMove } from '../../app/app-state.js';
import type { SetupDraft } from '../setup-draft.js';

/** What a module's setup screen is given. */
export interface ModuleScreenProps extends StepProps {
  /** Supplies the ids of what is entered. */
  readonly ids: IdSource;
  /** True while the file is being made; the screen's own buttons are off. */
  readonly busy: boolean;
  /** Finish the dialog, then make `next` of the app state once the budget is open. */
  readonly onFinishThen: (next: StateMove) => void;
}

/** What every setup screen is given. */
export interface StepProps {
  readonly draft: SetupDraft;
  readonly onChange: (next: SetupDraft) => void;
}
