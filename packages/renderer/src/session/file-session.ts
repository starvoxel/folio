// ------------------------------
// file-session.ts
//
// Author: Starvoxel AI Agent - 2026-11-28
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The one place that opens, creates and saves budget files: wraps the file store, codec and lock so
 * screens never see bytes or stamps.
 */

import {
  createBudget,
  DECODE_FAILURE_CODE,
  decodeFolio,
  encodeFolio,
  err,
  modulesMentioning,
  ok,
  type BudgetModel,
  type CarriedModules,
  type CarriedParts,
  type Clock,
  type DamagedLine,
  type DecodeFailure,
  type Digest,
  type Id,
  type Result,
} from '@folio/core';
import {
  FILE_EVENT_KIND,
  HOST_ERROR_CODE,
  LOGGED_RECORD,
  hostErrorCode,
  OPEN_FAILURE_REASON,
  SAVE_REFUSAL_REASON,
  TRANSFER_REFUSAL_REASON,
  type FileEvent,
  type FileRef,
  type FileStamp,
  type FileStore,
  type OpenFailureReason,
  type SaveRefusalReason,
  type SaveTrigger,
  type TransferMatchLog,
} from '@folio/host-api';

import { inlineEncoder, type SaveEncoder } from './save-encoder.js';

/** What a session needs from the outside. */
export interface FileSessionDeps {
  readonly store: FileStore;
  readonly digest: Digest;
  readonly clock: Clock;
  readonly appVersion: string;
  /** Ask the person where to save a new file; null when they cancel. */
  readonly chooseSaveLocation: (suggestedName: string) => Promise<FileRef | null>;
  /** Tell the log what happened, as a closed event. It never throws. */
  readonly report: (event: FileEvent) => void;
  /** Encodes the model for `save`, in a worker where the host has one; on this thread if omitted. */
  readonly encode?: SaveEncoder;
}

/** A file that is open: its model, where it lives and what was dropped on the way in. */
export interface OpenedFile {
  readonly model: BudgetModel;
  readonly file: FileRef;
  /** JSONL lines that could not be read and were left out (AD-2). */
  readonly damagedLines: readonly DamagedLine[];
  /** True when the model came from a backup, so saving will replace a damaged file. */
  readonly fromBackup: boolean;
}

/** The kind of every open failure. */
export const OPEN_FAILURE_KIND = {
  locked: 'locked',
  notFound: 'notFound',
  unreadable: 'unreadable',
  invalidFile: 'invalidFile',
} as const;

/** The kind of every create failure. */
export const CREATE_FAILURE_KIND = {
  cancelled: 'cancelled',
  locked: 'locked',
  writeFailed: 'writeFailed',
} as const;

/** The kind of every save failure. */
export const SAVE_FAILURE_KIND = {
  noFile: 'noFile',
  ...SAVE_REFUSAL_REASON,
} as const;

/** Why a file could not be opened. */
export type OpenFailure =
  | {
      readonly kind: typeof OPEN_FAILURE_KIND.locked;
      readonly holder: string;
      readonly stale: boolean;
    }
  | { readonly kind: typeof OPEN_FAILURE_KIND.notFound }
  | { readonly kind: typeof OPEN_FAILURE_KIND.unreadable }
  | {
      readonly kind: typeof OPEN_FAILURE_KIND.invalidFile;
      readonly failure: DecodeFailure;
      /** The newest backup, when the damage is the kind a backup can repair. */
      readonly backup: FileRef | null;
    };

/** Why a file could not be created. */
export type CreateFailure =
  | { readonly kind: typeof CREATE_FAILURE_KIND.cancelled }
  | {
      readonly kind: typeof CREATE_FAILURE_KIND.locked;
      readonly holder: string;
      readonly stale: boolean;
    }
  | { readonly kind: typeof CREATE_FAILURE_KIND.writeFailed };

/** Why a save did not happen. Nothing is written in any of these cases. */
export type SaveFailure =
  | { readonly kind: typeof SAVE_FAILURE_KIND.noFile }
  | { readonly kind: typeof SAVE_FAILURE_KIND.changedOnDisk }
  | { readonly kind: typeof SAVE_FAILURE_KIND.fileGone }
  | { readonly kind: typeof SAVE_FAILURE_KIND.failed };

/** Options of `open`. */
export interface OpenOptions {
  /** Replace a stale lock, after the person was told (AD-12). */
  readonly takeOverStale?: boolean;
}

/**
 * The one open file and everything done to it (AD-19): create, open, save and close, through the
 * file store, the codec and the lock. Screens never see bytes or stamps.
 */
export interface FileSession {
  /** The file that is open now, or null. */
  readonly current: FileRef | null;
  /** Ask where to save, then write a new empty budget there, locked and backed up. */
  create(
    name: string,
    enabledModules?: readonly string[],
  ): Promise<Result<OpenedFile, CreateFailure>>;
  /** Lock, read, check and open a file; the old file is let go only when the new one opened. */
  open(file: FileRef, options?: OpenOptions): Promise<Result<OpenedFile, OpenFailure>>;
  /** Open the backup of a damaged file, so that saving replaces the damaged one (H1.11). */
  openBackup(original: FileRef, backup: FileRef): Promise<Result<OpenedFile, OpenFailure>>;
  /**
   * Save the model to the open file, refusing when it changed on disk since it was read. The log
   * gets the outcome and what started the save.
   */
  save(model: BudgetModel, trigger: SaveTrigger): Promise<Result<null, SaveFailure>>;
  /** The carried modules of the open file that mention an account, for the delete rule. */
  modulesReferencing(accountId: Id<'Account'>): readonly string[];
  /** Log that a delete was refused because carried modules refer to the account. */
  reportReferenceRefused(accountId: Id<'Account'>, modules: readonly string[]): void;
  /** Log what a search for transfers found, or that it failed when null. */
  reportTransferMatch(found: TransferMatchLog | null): void;
  /** Log that a decision about a transfer was refused because a month is closed. */
  reportTransferRefused(): void;
  /** Release the lock and forget the file. */
  close(): Promise<void>;
}

/** Why a lock was not acquired: held by another holder, or the host could not be asked. */
type LockRefusal = { readonly holder: string; readonly stale: boolean } | 'failed';

interface Open {
  readonly file: FileRef;
  readonly stamp: FileStamp;
  readonly carried: CarriedParts;
  readonly carriedModules: CarriedModules;
}

const DAMAGE_A_BACKUP_CANNOT_REPAIR: ReadonlySet<DecodeFailure['code']> = new Set([
  DECODE_FAILURE_CODE.newerFormat,
]);

/**
 * Make a file name to suggest from a budget's name.
 * @param name - The budget's name.
 * @returns The name with characters that file systems refuse replaced, plus the extension.
 */
function suggestedFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/gu, '-').trim();
  return `${cleaned === '' ? 'Budget' : cleaned}.folio`;
}

/**
 * Turn what a host call rejected with into the reason the session reports.
 * @param error - Whatever was thrown.
 * @returns A missing file, or an unreadable one for every other cause.
 */
function readFailureKind(error: unknown): 'notFound' | 'unreadable' {
  return hostErrorCode(error) === HOST_ERROR_CODE.notFound
    ? OPEN_FAILURE_KIND.notFound
    : OPEN_FAILURE_KIND.unreadable;
}

/**
 * Make a file session.
 * @param deps - The store, the digest, the clock and the log.
 * @returns The session, with no file open.
 */
export function createFileSession(deps: FileSessionDeps): FileSession {
  const { store, digest, report } = deps;
  const encode = deps.encode ?? inlineEncoder(digest);
  let open: Open | null = null;

  const release = async (file: FileRef): Promise<void> => {
    try {
      await store.unlock(file);
    } catch {
      // A lock that cannot be released goes stale by itself; there is nothing to show the person.
    }
  };

  const closeCurrent = async (): Promise<void> => {
    const previous = open;
    open = null;
    if (previous !== null) {
      await release(previous.file);
    }
  };

  const backUpQuietly = async (file: FileRef, bytes: Uint8Array): Promise<void> => {
    try {
      await store.backUp(file, bytes);
    } catch {
      // A failed backup must not stop the person from working; the next open tries again.
    }
  };

  const failOpen = (
    reason: OpenFailureReason,
    failure: OpenFailure,
  ): Result<never, OpenFailure> => {
    report({ kind: FILE_EVENT_KIND.openFailed, reason });
    return err(failure);
  };

  // What a lock that was not acquired means for an open: held by someone, or not even asked.
  const failLock = (refusal: LockRefusal): Result<never, OpenFailure> =>
    refusal === 'failed'
      ? failOpen(OPEN_FAILURE_REASON.unreadable, { kind: OPEN_FAILURE_KIND.unreadable })
      : failOpen(OPEN_FAILURE_REASON.locked, { kind: OPEN_FAILURE_KIND.locked, ...refusal });

  // Let go of a file that was locked for an open that then failed to read it.
  const failRead = async (file: FileRef, error: unknown): Promise<Result<never, OpenFailure>> => {
    await release(file);
    const kind = readFailureKind(error);
    return failOpen(OPEN_FAILURE_REASON[kind], { kind });
  };

  // Let go of the file that a successful open replaced.
  const releaseReplaced = async (previous: Open | null): Promise<void> => {
    if (previous !== null) {
      await release(previous.file);
    }
  };

  const decodeInto = async (
    file: FileRef,
    contents: Uint8Array,
    stamp: FileStamp,
    fromBackup: boolean,
  ): Promise<Result<OpenedFile, OpenFailure>> => {
    const decoded = await decodeFolio(contents, { digest });
    if (!decoded.ok) {
      const backup =
        fromBackup || DAMAGE_A_BACKUP_CANNOT_REPAIR.has(decoded.error.code)
          ? null
          : await store.latestBackup(file).catch(() => null);
      await release(file);
      return failOpen(decoded.error.code, {
        kind: OPEN_FAILURE_KIND.invalidFile,
        failure: decoded.error,
        backup,
      });
    }
    const { model, carried, carriedModules, modules, damagedLines } = decoded.value;
    if (!fromBackup) {
      await backUpQuietly(file, contents);
    }
    open = { file, stamp, carried, carriedModules };
    report({
      kind: FILE_EVENT_KIND.opened,
      damagedLines: damagedLines.length,
      fromBackup,
      modules: modules.map(({ name, version }) => ({ name, version })),
    });
    for (const { name, version } of modules.filter((module) => module.carried)) {
      report({ kind: FILE_EVENT_KIND.moduleCarried, name, version });
    }
    return ok({ model, file, damagedLines, fromBackup });
  };

  const lockFile = async (
    file: FileRef,
    takeOverStale: boolean,
  ): Promise<Result<null, LockRefusal>> => {
    try {
      const lock = await store.lock(file, { takeOverStale });
      return lock.kind === 'acquired' ? ok(null) : err({ holder: lock.holder, stale: lock.stale });
    } catch {
      return err('failed');
    }
  };

  return {
    get current() {
      return open?.file ?? null;
    },

    create: async (name, enabledModules) => {
      const location = await deps.chooseSaveLocation(suggestedFileName(name));
      if (location === null) {
        return err({ kind: CREATE_FAILURE_KIND.cancelled });
      }
      if (open?.file.path === location.path) {
        // The lock is ours already; letting go of the old file afterwards would free the new one.
        await closeCurrent();
      }
      const locked = await lockFile(location, false);
      if (!locked.ok) {
        return err(
          locked.error === 'failed'
            ? { kind: CREATE_FAILURE_KIND.writeFailed }
            : { kind: CREATE_FAILURE_KIND.locked, ...locked.error },
        );
      }
      const previous = open;
      try {
        const model = createBudget(name, deps.clock, enabledModules);
        const bytes = await encodeFolio(model, { digest, appVersion: deps.appVersion });
        const saved = await store.save(location, bytes, null);
        if (saved.kind !== 'saved') {
          throw new Error('Unexpected save result');
        }
        await backUpQuietly(location, bytes);
        open = { file: location, stamp: saved.stamp, carried: {}, carriedModules: {} };
        if (previous !== null) {
          await release(previous.file);
        }
        report({ kind: FILE_EVENT_KIND.created });
        return ok({ model, file: location, damagedLines: [], fromBackup: false });
      } catch {
        await release(location);
        return err({ kind: CREATE_FAILURE_KIND.writeFailed });
      }
    },

    open: async (file, options) => {
      if (open?.file.path === file.path) {
        await closeCurrent();
      }
      const locked = await lockFile(file, options?.takeOverStale === true);
      if (!locked.ok) {
        return failLock(locked.error);
      }
      const previous = open;
      try {
        const { bytes, stamp } = await store.open(file);
        const result = await decodeInto(file, bytes, stamp, false);
        if (result.ok) {
          await releaseReplaced(previous);
        }
        return result;
      } catch (error) {
        return failRead(file, error);
      }
    },

    openBackup: async (original, backup) => {
      if (open?.file.path === original.path) {
        await closeCurrent();
      }
      const locked = await lockFile(original, false);
      if (!locked.ok) {
        return failLock(locked.error);
      }
      const previous = open;
      try {
        const [copy, current] = await Promise.all([store.open(backup), store.open(original)]);
        const result = await decodeInto(original, copy.bytes, current.stamp, true);
        if (result.ok) {
          await releaseReplaced(previous);
        }
        return result;
      } catch (error) {
        return failRead(original, error);
      }
    },

    save: async (model, trigger) => {
      if (open === null) {
        return err({ kind: SAVE_FAILURE_KIND.noFile });
      }
      const { file, stamp, carried, carriedModules } = open;
      const refuse = (reason: SaveRefusalReason): Result<never, SaveFailure> => {
        report({ kind: FILE_EVENT_KIND.saveRefused, trigger, reason });
        return err({ kind: reason });
      };
      try {
        const bytes = await encode(model, { appVersion: deps.appVersion, carried, carriedModules });
        const saved = await store.save(file, bytes, stamp);
        if (saved.kind === 'changedOnDisk') {
          return refuse(SAVE_REFUSAL_REASON.changedOnDisk);
        }
        open = { file, stamp: saved.stamp, carried, carriedModules };
        report({ kind: FILE_EVENT_KIND.saved, trigger });
        return ok(null);
      } catch (error) {
        return refuse(
          hostErrorCode(error) === HOST_ERROR_CODE.notFound
            ? SAVE_REFUSAL_REASON.fileGone
            : SAVE_REFUSAL_REASON.failed,
        );
      }
    },

    modulesReferencing: (accountId) => modulesMentioning(open?.carriedModules ?? {}, accountId),

    reportReferenceRefused: (accountId, modules) => {
      for (const module of modules) {
        report({
          kind: FILE_EVENT_KIND.referenceRefused,
          record: LOGGED_RECORD.account,
          id: accountId,
          module,
        });
      }
    },

    reportTransferMatch: (found) => {
      report(
        found === null
          ? { kind: FILE_EVENT_KIND.transferMatchFailed }
          : { kind: FILE_EVENT_KIND.transfersMatched, ...found },
      );
    },

    reportTransferRefused: () => {
      report({
        kind: FILE_EVENT_KIND.transferRefused,
        reason: TRANSFER_REFUSAL_REASON.monthLocked,
      });
    },

    close: closeCurrent,
  };
}
