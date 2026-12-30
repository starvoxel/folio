// ------------------------------
// mapping-step.ts
//
// Author: Starvoxel AI Agent - 2026-12-26
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The import dialog's step for a file no format fits (I1.4), as pure moves: what the person said the
 * columns are, and the format their answers make. It is saved only when they import.
 */

import {
  fileColumns,
  formatNameList,
  ownProfile,
  readWithProfile,
  seemsToNameColumns,
  type CsvTable,
  type FileColumn,
  type ImportAccount,
  type ImportFile,
  type ImportFailure,
  type ProviderProfile,
} from '@folio/core';

import {
  EMPTY_PROFILE_FORM,
  PROFILE_PROBLEM,
  readProfileForm,
  type ProfileForm,
  type ProfileProblems,
} from '../settings/profile-form.js';
import {
  IMPORT_FLOW_KIND,
  previewOf,
  type ImportFlow,
  type StageFile,
  type UnknownFile,
} from './import-flow.js';
import { MAPPING_TEXT } from './import-messages.js';

/**
 * List the columns of the file as the step shows them.
 * @param table - The file.
 * @param hasHeaderRow - Whether its first line names them.
 * @returns The columns, with what their first rows hold.
 */
export function shownColumns(table: CsvTable, hasHeaderRow: boolean): readonly FileColumn[] {
  const { sampleRows, columnAt } = MAPPING_TEXT;
  return fileColumns(table, hasHeaderRow, sampleRows.length, columnAt);
}

/**
 * Ask what the columns of the file being read are.
 * @param flow - The current step.
 * @param file - The file.
 * @param start - The new format's id, and the name to suggest.
 * @returns The step; the same one when no file was being read.
 */
export function startMapping(
  flow: ImportFlow,
  file: UnknownFile,
  start: Pick<ProviderProfile, 'id' | 'name'>,
): ImportFlow {
  if (flow.kind !== IMPORT_FLOW_KIND.reading) {
    return flow;
  }
  const form = { ...EMPTY_PROFILE_FORM, name: start.name };
  return {
    kind: IMPORT_FLOW_KIND.mapping,
    file,
    profileId: start.id,
    form: withHeaderRow(form, file.table, seemsToNameColumns(file.table)),
    problems: {},
    unreadable: null,
  };
}

/**
 * Change some answers. Saying whether the file names its columns changes the columns there are, so
 * those chosen before are asked again.
 * @param flow - The current step.
 * @param changes - The answers that change.
 * @returns The step with them; the same one on any other step.
 */
export function changeMapping(flow: ImportFlow, changes: Partial<ProfileForm>): ImportFlow {
  if (flow.kind !== IMPORT_FLOW_KIND.mapping) {
    return flow;
  }
  const form = { ...flow.form, ...changes };
  return {
    ...flow,
    form:
      form.hasHeaderRow === flow.form.hasHeaderRow
        ? form
        : withHeaderRow(form, flow.file.table, form.hasHeaderRow),
  };
}

/** What finishing the step needs from the open budget. */
export interface MappingBudget {
  /** Tells whether another format has the name. */
  readonly isNameTaken: (profile: ProviderProfile) => boolean;
  /** The account to start with, now that the file has a format; null lets the person choose. */
  readonly accountFor: (file: ImportFile) => ImportAccount | null;
  readonly stage: StageFile;
}

/**
 * Read the file with the answers.
 * @param flow - The current step.
 * @param budget - What the open budget says about the new format.
 * @returns The preview, or the step again with what to correct.
 */
export function finishMapping(flow: ImportFlow, budget: MappingBudget): ImportFlow {
  if (flow.kind !== IMPORT_FLOW_KIND.mapping) {
    return flow;
  }
  const again = (problems: ProfileProblems, unreadable: ImportFailure | null): ImportFlow => ({
    ...flow,
    problems,
    unreadable,
  });
  const contents = readProfileForm(flow.form);
  if (!contents.ok) {
    return again(contents.error, null);
  }
  const profile = ownProfile(flow.profileId, contents.value);
  if (budget.isNameTaken(profile)) {
    return again({ name: PROFILE_PROBLEM.nameTaken }, null);
  }
  const read = readWithProfile(flow.file.table, profile);
  if (!read.ok) {
    return again({}, read.error);
  }
  const { name, hash } = flow.file;
  const mapping = { ...flow, problems: {}, unreadable: null };
  const file = { name, hash, contents: read.value };
  return previewOf(file, budget.accountFor(read.value), budget.stage, mapping);
}

/**
 * @param flow - The current step.
 * @returns The format made for the file being checked, or null when it was a known one.
 */
export function newProfileOf(flow: ImportFlow): ProviderProfile | null {
  return flow.kind === IMPORT_FLOW_KIND.preview && flow.mapping !== null
    ? flow.file.contents.profile
    : null;
}

/**
 * @param form - The answers.
 * @param table - The file.
 * @param hasHeaderRow - Whether its first line names the columns.
 * @returns The answers with the file's columns, and none of them chosen.
 */
function withHeaderRow(form: ProfileForm, table: CsvTable, hasHeaderRow: boolean): ProfileForm {
  const { name, dateKind, dateFormat, amountKind, moneyOut } = form;
  return {
    ...EMPTY_PROFILE_FORM,
    ...{ name, dateKind, dateFormat, amountKind, moneyOut },
    hasHeaderRow,
    columnNames: formatNameList(shownColumns(table, hasHeaderRow).map((column) => column.name)),
  };
}
