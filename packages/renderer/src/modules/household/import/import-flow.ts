// ------------------------------
// import-flow.ts
//
// Author: Starvoxel AI Agent - 2026-12-24
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The state machine of the import dialog: choose a file, read it, say what its columns are when no
 * format fits (`mapping-step.ts`), check the preview, import. Each move is a pure function, so what
 * each step may do is tested without a screen.
 */

import {
  clearMissing,
  includeRow,
  replaceWithRow,
  ROW_FATE,
  rowFate,
  type CommandFailure,
  type CsvTable,
  type Id,
  type ImportAccount,
  type ImportDraft,
  type ImportFailure,
  type ImportFile,
  type Result,
  type StagingFailure,
  type TransfersSeam,
} from '@folio/core';
import type { FileRef, PendingImportLog } from '@folio/host-api';

import type { ProfileForm, ProfileProblems } from '../settings/profile-form.js';

/** The steps of the import dialog. */
export const IMPORT_FLOW_KIND = {
  choosing: 'choosing',
  reading: 'reading',
  mapping: 'mapping',
  preview: 'preview',
  done: 'done',
} as const;

/** The kind of every reason a chosen file was not read. */
export const FILE_PROBLEM_KIND = {
  notFound: 'notFound',
  unreadable: 'unreadable',
  invalid: 'invalid',
} as const;

/** Why a chosen file was not read. Nothing is added in any case. */
export type FileProblem =
  | { readonly kind: typeof FILE_PROBLEM_KIND.notFound }
  | { readonly kind: typeof FILE_PROBLEM_KIND.unreadable }
  | { readonly kind: typeof FILE_PROBLEM_KIND.invalid; readonly failure: ImportFailure };

/** A file that was not read, and why. */
export interface UnreadFile {
  readonly name: string;
  readonly problem: FileProblem;
}

/** A chosen file that was read. */
export interface ChosenFile {
  readonly name: string;
  /** SHA-256 of its bytes, for each row's source fingerprint. */
  readonly hash: string;
  readonly contents: ImportFile;
}

/** A chosen file whose columns no format knows. */
export interface UnknownFile {
  readonly name: string;
  readonly hash: string;
  readonly table: CsvTable;
}

/** The step that asks what the columns of an unknown file are (I1.4). */
export interface MappingStep {
  readonly kind: typeof IMPORT_FLOW_KIND.mapping;
  readonly file: UnknownFile;
  /** The id the new format gets, kept when the person comes back to this step. */
  readonly profileId: string;
  readonly form: ProfileForm;
  /** The answers to correct, from the last try. */
  readonly problems: ProfileProblems;
  /** Why the file could not be read with the answers when last tried; null otherwise. */
  readonly unreadable: ImportFailure | null;
}

/** A file staged against an account: the draft, or why the account cannot take it. */
export type Staged = Result<ImportDraft, StagingFailure>;

/** The preview step. */
export interface PreviewStep {
  readonly kind: typeof IMPORT_FLOW_KIND.preview;
  readonly file: ChosenFile;
  readonly accountId: Id<'Account'> | null;
  /** Null until an account is chosen. */
  readonly staged: Staged | null;
  /** Why the import was refused when it was last tried; null otherwise. */
  readonly refused: CommandFailure | null;
  /** The step that gave the file its format, to go back to; null for a file Folio knew. */
  readonly mapping: MappingStep | null;
}

/** Where the import dialog is. It lives in the dialog, since the rows are household data. */
export type ImportFlow =
  | { readonly kind: typeof IMPORT_FLOW_KIND.choosing; readonly unread: UnreadFile | null }
  | { readonly kind: typeof IMPORT_FLOW_KIND.reading; readonly file: FileRef }
  | MappingStep
  | PreviewStep
  | {
      readonly kind: typeof IMPORT_FLOW_KIND.done;
      readonly accountId: Id<'Account'>;
      readonly added: number;
      /** Pending transactions the import replaced with their later version. */
      readonly replaced: number;
      /** Pending transactions the import removed, since the file no longer had them. */
      readonly cleared: number;
    };

/** The step the dialog opens on. */
export const IMPORT_START: ImportFlow = { kind: IMPORT_FLOW_KIND.choosing, unread: null };

/** Stages the file against an account of the open budget. */
export type StageFile = (file: ChosenFile, into: ImportAccount) => Staged;

/**
 * Show what became of reading a file: the preview, with the suggested account already staged, or
 * the first step again with the problem.
 * @param flow - The current step.
 * @param read - The file, or why it was not read.
 * @param suggested - The account to start with, or null to let the person choose.
 * @param stage - Stages the file against an account.
 * @returns The next step; the same one when no file was being read.
 */
export function settleReading(
  flow: ImportFlow,
  read: Result<ChosenFile, FileProblem>,
  suggested: ImportAccount | null,
  stage: StageFile,
): ImportFlow {
  if (flow.kind !== IMPORT_FLOW_KIND.reading) {
    return flow;
  }
  return read.ok
    ? previewOf(read.value, suggested, stage, null)
    : {
        kind: IMPORT_FLOW_KIND.choosing,
        unread: { name: flow.file.name, problem: read.error },
      };
}

/**
 * Stage the file against another account. Keep and skip choices start again, since the duplicates
 * are different ones.
 * @param flow - The current step.
 * @param into - The chosen account.
 * @param stage - Stages the file against an account.
 * @returns The preview for that account; the same step when it is not the preview.
 */
export function chooseAccount(flow: ImportFlow, into: ImportAccount, stage: StageFile): ImportFlow {
  return flow.kind === IMPORT_FLOW_KIND.preview
    ? previewOf(flow.file, into, stage, flow.mapping)
    : flow;
}

/**
 * Go one step back.
 * @param flow - The current step.
 * @returns The step that asked for the file's columns, with the answers, or the first step.
 */
export function goBack(flow: ImportFlow): ImportFlow {
  return (flow.kind === IMPORT_FLOW_KIND.preview ? flow.mapping : null) ?? IMPORT_START;
}

/**
 * Keep or skip one row of the preview (I1.8).
 * @param flow - The current step.
 * @param line - The row's line in the file.
 * @param isIncluded - True to add the row.
 * @param transfers - Suggests transfers for the rows as now chosen.
 * @returns The preview with the choice; the same step when there is no draft.
 */
export function chooseRow(
  flow: ImportFlow,
  line: number,
  isIncluded: boolean,
  transfers: TransfersSeam,
): ImportFlow {
  const draft = draftOf(flow);
  return flow.kind !== IMPORT_FLOW_KIND.preview || draft === null
    ? flow
    : { ...flow, staged: { ok: true, value: includeRow(draft, line, isIncluded, transfers) } };
}

/**
 * Let one row take the place of the pending transaction it matches, or be added beside it (I1.26).
 * @param flow - The current step.
 * @param line - The row's line in the file.
 * @param isReplacing - True to replace.
 * @param transfers - Suggests transfers for the rows as now chosen.
 * @returns The preview with the choice; the same step when there is no draft.
 */
export function chooseReplacing(
  flow: ImportFlow,
  line: number,
  isReplacing: boolean,
  transfers: TransfersSeam,
): ImportFlow {
  const draft = draftOf(flow);
  return flow.kind !== IMPORT_FLOW_KIND.preview || draft === null
    ? flow
    : {
        ...flow,
        staged: { ok: true, value: replaceWithRow(draft, line, isReplacing, transfers) },
      };
}

/**
 * Clear a pending transaction the file no longer has, or keep it (I1.28).
 * @param flow - The current step.
 * @param id - The pending transaction.
 * @param isCleared - True to remove it with the import.
 * @returns The preview with the choice; the same step when there is no draft.
 */
export function chooseClearing(
  flow: ImportFlow,
  id: Id<'Transaction'>,
  isCleared: boolean,
): ImportFlow {
  const draft = draftOf(flow);
  return flow.kind !== IMPORT_FLOW_KIND.preview || draft === null
    ? flow
    : { ...flow, staged: { ok: true, value: clearMissing(draft, id, isCleared) } };
}

/**
 * Show what became of the import: the last step, or the preview again with the refusal.
 * @param flow - The current step.
 * @param refused - Why the import was refused, or null when it was made.
 * @returns The next step; the same one when there was nothing to import.
 */
export function settleImport(flow: ImportFlow, refused: CommandFailure | null): ImportFlow {
  const draft = draftOf(flow);
  if (flow.kind !== IMPORT_FLOW_KIND.preview || draft === null) {
    return flow;
  }
  return refused === null
    ? {
        kind: IMPORT_FLOW_KIND.done,
        accountId: draft.accountId,
        added: addedCount(draft),
        replaced: replacedCount(draft),
        cleared: clearedCount(draft),
      }
    : { ...flow, refused };
}

/**
 * @param flow - The current step.
 * @returns The draft the preview shows, or null when there is none.
 */
export function draftOf(flow: ImportFlow): ImportDraft | null {
  return flow.kind === IMPORT_FLOW_KIND.preview && flow.staged?.ok === true
    ? flow.staged.value
    : null;
}

/**
 * @param draft - A draft.
 * @returns How many transactions confirming it adds.
 */
export function addedCount(draft: ImportDraft): number {
  return draft.months.reduce((sum, month) => sum + month.added, 0);
}

/**
 * @param draft - A draft.
 * @returns How many pending transactions confirming it replaces.
 */
export function replacedCount(draft: ImportDraft): number {
  return draft.months.reduce((sum, month) => sum + month.replaced, 0);
}

/**
 * @param draft - A draft.
 * @returns How many pending transactions confirming it clears.
 */
export function clearedCount(draft: ImportDraft): number {
  return draft.missing.filter((held) => held.isCleared).length;
}

/**
 * @param draft - A draft that was imported.
 * @returns What the log says of its pending transactions, or null when it had none.
 */
export function pendingLogOf(draft: ImportDraft): PendingImportLog | null {
  const pending = draft.rows.filter((row) => row.isPending);
  const added = pending.filter((row) => rowFate(row) === ROW_FATE.add).length;
  const skipped = pending.filter((row) => rowFate(row) === ROW_FATE.skip && !row.isDuplicate);
  const log = {
    added,
    replaced: replacedCount(draft),
    cleared: clearedCount(draft),
    leftOut: draft.pendingUnread + skipped.length,
  };
  return Object.values(log).some((count) => count > 0) ? log : null;
}

/**
 * @param file - The file that was read.
 * @param into - The account, or null when none is chosen.
 * @param stage - Stages the file against an account.
 * @param mapping - The step that gave the file its format, or null.
 * @returns The preview step.
 */
export function previewOf(
  file: ChosenFile,
  into: ImportAccount | null,
  stage: StageFile,
  mapping: MappingStep | null,
): PreviewStep {
  return {
    kind: IMPORT_FLOW_KIND.preview,
    file,
    accountId: into?.account.id ?? null,
    staged: into === null ? null : stage(file, into),
    refused: null,
    mapping,
  };
}
