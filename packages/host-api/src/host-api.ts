// ------------------------------
// host-api.ts
//
// Author: Starvoxel AI Agent - 2026-11-13
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * The interface between the app and its host: dialogs, files, locks, backups, settings, menu
 * commands and file drops. The desktop and the mock each implement it.
 */

/**
 * A file the host knows about. `path` is meaningful only to the host that made it: a file-system
 * path on the desktop, a handle name in a browser. Callers pass it back and never parse it.
 */
export interface FileRef {
  readonly path: string;
  readonly name: string;
}

/** What identifies the state of a file on disk, for the on-disk change check (AD-12). */
export interface FileStamp {
  readonly modifiedMs: number;
  readonly sizeBytes: number;
}

/** A named group of file extensions for a file dialog, without the dot. */
export interface FileFilter {
  readonly name: string;
  readonly extensions: readonly string[];
}

/** Options for the native open dialog. */
export interface OpenDialogOptions {
  readonly title?: string;
  readonly filters?: readonly FileFilter[];
  /** Whether several files can be chosen at once; one when omitted. */
  readonly multiple?: boolean;
}

/** Options for the native save dialog. */
export interface SaveDialogOptions {
  readonly title?: string;
  readonly suggestedName?: string;
  readonly filters?: readonly FileFilter[];
}

/** The bytes of a file together with the stamp they were read at. */
export interface FileContents {
  readonly bytes: Uint8Array;
  readonly stamp: FileStamp;
}

/** The outcome of an atomic write. */
export type WriteResult =
  | { readonly kind: 'saved'; readonly stamp: FileStamp }
  | { readonly kind: 'changedOnDisk'; readonly current: FileStamp };

/** The outcome of asking for the sidecar lock of a file (AD-12). */
export type LockResult =
  | { readonly kind: 'acquired' }
  | { readonly kind: 'held'; readonly holder: string; readonly stale: boolean };

/** Options of `acquireLock`. */
export interface LockOptions {
  /** Replace a lock that is stale (its holder is gone) instead of reporting it. */
  readonly takeOverStale?: boolean;
}

/** Why opening a budget file failed, as the host logs it; a closed list, so no text crosses over. */
export const OPEN_FAILURE_REASON = {
  locked: 'locked',
  notFound: 'notFound',
  unreadable: 'unreadable',
  notAZip: 'notAZip',
  manifestMissing: 'manifestMissing',
  manifestInvalid: 'manifestInvalid',
  newerFormat: 'newerFormat',
  partMissing: 'partMissing',
  checksumMismatch: 'checksumMismatch',
  schemaInvalid: 'schemaInvalid',
  migrationFailed: 'migrationFailed',
} as const;

/** One of the open failure reasons. */
export type OpenFailureReason = (typeof OPEN_FAILURE_REASON)[keyof typeof OPEN_FAILURE_REASON];

/** The kind of every file event. */
export const FILE_EVENT_KIND = {
  created: 'created',
  opened: 'opened',
  openFailed: 'openFailed',
  moduleCarried: 'moduleCarried',
  referenceRefused: 'referenceRefused',
  commandRefused: 'commandRefused',
  moduleSwitched: 'moduleSwitched',
  saved: 'saved',
  saveRefused: 'saveRefused',
  transfersMatched: 'transfersMatched',
  transferMatchFailed: 'transferMatchFailed',
  transferRefused: 'transferRefused',
  rulesRun: 'rulesRun',
  rulesRunFailed: 'rulesRunFailed',
  ruleSkipped: 'ruleSkipped',
  pendingImported: 'pendingImported',
  pendingSettled: 'pendingSettled',
  pendingRefused: 'pendingRefused',
} as const;

/** What started a save, as the log may say it (H1.6 to H1.6.4). */
export const SAVE_TRIGGER = {
  autosave: 'autosave',
  manual: 'manual',
  close: 'close',
  monthChange: 'monthChange',
  import: 'import',
  setup: 'setup',
} as const;

/** What started a save. */
export type SaveTrigger = (typeof SAVE_TRIGGER)[keyof typeof SAVE_TRIGGER];

/** Why a save wrote nothing, as the log may say it (AD-12). */
export const SAVE_REFUSAL_REASON = {
  changedOnDisk: 'changedOnDisk',
  fileGone: 'fileGone',
  failed: 'failed',
} as const;

/** Why a save wrote nothing. */
export type SaveRefusalReason = (typeof SAVE_REFUSAL_REASON)[keyof typeof SAVE_REFUSAL_REASON];

/** The kinds of record a log line may name when a delete is refused. */
export const LOGGED_RECORD = { account: 'account', observation: 'observation' } as const;

/** One of the kinds of record a log line may name. */
export type LoggedRecord = (typeof LOGGED_RECORD)[keyof typeof LOGGED_RECORD];

/** A module found in a file, as the log may say it: its name and version, nothing else. */
export interface ModuleLog {
  readonly name: string;
  readonly version: number;
}

/** Why a decision about a transfer was refused, as the log may say it. */
export const TRANSFER_REFUSAL_REASON = { monthLocked: 'monthLocked' } as const;

/** Why a decision about a transfer was refused. */
export type TransferRefusalReason =
  (typeof TRANSFER_REFUSAL_REASON)[keyof typeof TRANSFER_REFUSAL_REASON];

/** What became of a pending transaction the person settled, as the log may say it. */
export const PENDING_OUTCOME = { removed: 'removed', kept: 'kept' } as const;

/** What became of a pending transaction the person settled. */
export type PendingOutcome = (typeof PENDING_OUTCOME)[keyof typeof PENDING_OUTCOME];

/** Why a change to a pending transaction was refused, as the log may say it. */
export const PENDING_REFUSAL_REASON = {
  monthLocked: 'monthLocked',
  notPending: 'notPending',
} as const;

/** Why a change to a pending transaction was refused. */
export type PendingRefusalReason =
  (typeof PENDING_REFUSAL_REASON)[keyof typeof PENDING_REFUSAL_REASON];

/** What an import did with pending transactions, as the log may say it. */
export interface PendingImportLog {
  readonly added: number;
  /** Pending transactions a row of the file took the place of. */
  readonly replaced: number;
  /** Pending transactions removed because the file no longer had them. */
  readonly cleared: number;
  /** Pending rows that could not be read or that the person skipped. */
  readonly leftOut: number;
}

/** What one search for transfers found and how long it took, as the log may say it. */
export interface TransferMatchLog {
  readonly suggested: number;
  /** Matches with a side in a closed month. */
  readonly locked: number;
  readonly milliseconds: number;
}

/** What one run of the rules did and how long it took, as the log may say it. */
export interface RulesRunLog {
  readonly rows: number;
  readonly categorized: number;
  readonly milliseconds: number;
}

/** Why a rule could not be tried, as the log may say it. */
export const RULE_SKIP_REASON = {
  /** Some descriptions were too long for its pattern. */
  tooLong: 'tooLong',
  /** The pattern engine refuses its pattern. */
  unusable: 'unusable',
} as const;

/** Why a rule could not be tried. */
export type RuleSkipReason = (typeof RULE_SKIP_REASON)[keyof typeof RULE_SKIP_REASON];

/**
 * What the file session tells the host to log (AD-10). It is a closed list of facts, never text,
 * names or amounts, so a log line cannot carry financial data whatever the page sends.
 */
export type FileEvent =
  | { readonly kind: typeof FILE_EVENT_KIND.created }
  | {
      readonly kind: typeof FILE_EVENT_KIND.opened;
      readonly damagedLines: number;
      readonly fromBackup: boolean;
      readonly modules: readonly ModuleLog[];
    }
  | { readonly kind: typeof FILE_EVENT_KIND.openFailed; readonly reason: OpenFailureReason }
  | ({ readonly kind: typeof FILE_EVENT_KIND.moduleCarried } & ModuleLog)
  | {
      /** A delete was refused because a carried module refers to the record. */
      readonly kind: typeof FILE_EVENT_KIND.referenceRefused;
      readonly record: LoggedRecord;
      readonly id: string;
      readonly module: string;
    }
  | {
      /** A command was refused because its module is not active in this budget. */
      readonly kind: typeof FILE_EVENT_KIND.commandRefused;
      readonly module: string;
      /** The command's kind, never what it held. */
      readonly command: string;
    }
  | {
      /** A module was switched on or off in the open budget. */
      readonly kind: typeof FILE_EVENT_KIND.moduleSwitched;
      readonly module: string;
      readonly on: boolean;
    }
  | { readonly kind: typeof FILE_EVENT_KIND.saved; readonly trigger: SaveTrigger }
  | {
      readonly kind: typeof FILE_EVENT_KIND.saveRefused;
      readonly trigger: SaveTrigger;
      readonly reason: SaveRefusalReason;
    }
  | ({ readonly kind: typeof FILE_EVENT_KIND.transfersMatched } & TransferMatchLog)
  | { readonly kind: typeof FILE_EVENT_KIND.transferMatchFailed }
  | {
      readonly kind: typeof FILE_EVENT_KIND.transferRefused;
      readonly reason: TransferRefusalReason;
    }
  | ({ readonly kind: typeof FILE_EVENT_KIND.rulesRun } & RulesRunLog)
  | { readonly kind: typeof FILE_EVENT_KIND.rulesRunFailed }
  | {
      /** Names the rule by id only, never by its pattern. */
      readonly kind: typeof FILE_EVENT_KIND.ruleSkipped;
      readonly id: string;
      readonly reason: RuleSkipReason;
    }
  | ({ readonly kind: typeof FILE_EVENT_KIND.pendingImported } & PendingImportLog)
  | { readonly kind: typeof FILE_EVENT_KIND.pendingSettled; readonly outcome: PendingOutcome }
  | {
      readonly kind: typeof FILE_EVENT_KIND.pendingRefused;
      readonly reason: PendingRefusalReason;
    };

/** Commands the native or hamburger menu can send to the renderer (H1.14, H1.16). */
export type MenuCommand =
  | 'new'
  | 'open'
  | 'save'
  | 'saveAs'
  | 'closeFile'
  | 'undo'
  | 'redo'
  | 'importCsv'
  | 'settings'
  | 'about';

/** Every form-factor profile, in the order the layout registry and its tests use. */
export const FORM_FACTORS = ['desktop', 'web', 'tablet', 'phone'] as const;

/**
 * The kind of device the app runs on, chosen by the host and never guessed from the window width
 * (AD-21). It picks which family of layouts the renderer uses.
 */
export type FormFactor = (typeof FORM_FACTORS)[number];

/**
 * How the user points at the screen, as the host knows it. It decides touch target size and
 * whether hover-only controls may be used; the window width has nothing to do with either
 * (AD-21). A browser host reads the `pointer` and `hover` media queries here, so the renderer
 * itself never does.
 */
export interface InputStyle {
  /** `fine` for a mouse or trackpad, `coarse` for a finger. */
  readonly pointer: 'fine' | 'coarse';
  /** True when the primary input can hover over a control. */
  readonly hover: boolean;
}

/** Facts about the host the renderer may need. */
export interface HostInfo {
  readonly platform: 'win32' | 'darwin' | 'linux' | 'web';
  /** The form-factor profile that picks the layouts (AD-21). */
  readonly formFactor: FormFactor;
  /** The primary input style (AD-21). */
  readonly input: InputStyle;
  /** True only when the app was started with FOLIO_AUTOMATION=1 (AD-16). */
  readonly automation: boolean;
  readonly appVersion: string;
}

/** Stops listening when called. */
export type Unsubscribe = () => void;

/** Why a host call failed. */
export const HOST_ERROR_CODE = {
  notFound: 'notFound',
  permissionDenied: 'permissionDenied',
  unavailable: 'unavailable',
  invalid: 'invalid',
} as const;

/** One of the host error codes. */
export type HostErrorCode = (typeof HOST_ERROR_CODE)[keyof typeof HOST_ERROR_CODE];

/** A failed host call. The message never contains file contents or amounts. */
export class HostError extends Error {
  readonly code: HostErrorCode;

  /**
   * Create a host error.
   * @param code - What went wrong, for callers that branch on it.
   * @param message - A description that carries no financial data.
   */
  constructor(code: HostErrorCode, message: string) {
    super(message);
    this.name = 'HostError';
    this.code = code;
  }
}

const HOST_ERROR_CODES: readonly HostErrorCode[] = Object.values(HOST_ERROR_CODE);

/**
 * Put a code in front of a message, for crossing Electron's context bridge, which copies an
 * error's message but nothing else.
 * @param code - The failure's code.
 * @param message - The message, which carries no financial data.
 * @returns The message as `[code] message`.
 */
export function tagHostErrorMessage(code: HostErrorCode, message: string): string {
  return `[${code}] ${message}`;
}

/**
 * Read the code of a failed host call. A `HostError` from the mock or from the same world carries
 * it as `code`; one that crossed the context bridge carries it in a `[code]` message prefix.
 * @param error - Whatever a host call rejected with.
 * @returns The code, or null when the error did not come from a host call.
 */
export function hostErrorCode(error: unknown): HostErrorCode | null {
  if (error instanceof HostError) {
    return error.code;
  }
  const message = (error as { message?: unknown } | null)?.message;
  const found = typeof message === 'string' ? /^\[(\w+)\] /u.exec(message)?.[1] : undefined;
  return HOST_ERROR_CODES.find((code) => code === found) ?? null;
}

/**
 * The one door from the renderer to the operating system (AD-19). Electron implements it with a
 * preload bridge, tests use the in-memory mock, and a browser build can implement a read-only
 * subset. Everything the renderer needs from the machine goes through this interface.
 */
export interface HostApi {
  /** Report the platform, app version and whether automation is on. */
  getInfo(): Promise<HostInfo>;
  /** Ask the user for files to open, one unless `multiple` is set; none when they cancel. */
  showOpenDialog(options?: OpenDialogOptions): Promise<readonly FileRef[]>;
  /** Ask the user where to save; null when they cancel. */
  showSaveDialog(options?: SaveDialogOptions): Promise<FileRef | null>;
  /** Read a whole file. Rejects with a `HostError` when it is missing or unreadable. */
  readFile(file: FileRef): Promise<FileContents>;
  /**
   * Replace a file atomically: write a temporary file, flush, rename over the target (AD-12).
   * When `expected` is given and the file on disk no longer matches it, nothing is written; when
   * the file is gone it rejects with `notFound`.
   */
  writeFileAtomic(
    file: FileRef,
    bytes: Uint8Array,
    expected: FileStamp | null,
  ): Promise<WriteResult>;
  /**
   * Take the sidecar lock of a file, or report who holds it and whether the lock is stale. A stale
   * lock is replaced only when the caller asks for it, after the person has been told.
   */
  acquireLock(file: FileRef, options?: LockOptions): Promise<LockResult>;
  /** Release a lock this host holds. */
  releaseLock(file: FileRef): Promise<void>;
  /** Copy bytes into the app-data backup folder and return where they went (AD-12). */
  backUp(file: FileRef, bytes: Uint8Array): Promise<FileRef>;
  /** The newest backup of a file, which the person may then read; null when there is none. */
  latestBackup(file: FileRef): Promise<FileRef | null>;
  /** Record a file event in the log. It is fire and forget: a failure to log is never an error. */
  logFileEvent(event: FileEvent): Promise<void>;
  /** Read the machine settings (AD-11) as untrusted JSON; null when none are stored yet. */
  readSettings(): Promise<unknown>;
  /** Replace the machine settings. */
  writeSettings(settings: unknown): Promise<void>;
  /** Listen for menu commands; returns a function that stops listening. */
  onMenuCommand(listener: (command: MenuCommand) => void): Unsubscribe;
  /** Listen for files dropped on the window; returns a function that stops listening. */
  onFilesDropped(listener: (files: readonly FileRef[]) => void): Unsubscribe;
  /** Show a file in the system file manager. */
  revealInFolder(file: FileRef): Promise<void>;
  /** Quit the application. */
  quit(): Promise<void>;
  /**
   * Hold the app's close and quit while `active`, so the page can save or ask first (H1.6.3):
   * the host then tells the page through `onCloseRequested` instead of closing. `quit` ends it.
   */
  setCloseGuard(active: boolean): Promise<void>;
  /** Listen for a close or quit the guard held; returns a function that stops listening. */
  onCloseRequested(listener: () => void): Unsubscribe;
}
