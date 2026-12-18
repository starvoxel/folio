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

import type { SetupDraft } from '../setup-draft.js';

/** What every setup screen is given. */
export interface StepProps {
  readonly draft: SetupDraft;
  readonly onChange: (next: SetupDraft) => void;
}
