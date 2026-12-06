// ------------------------------
// codec.ts
//
// Author: Starvoxel AI Agent - 2026-11-27
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { z } from 'zod';

import type { BudgetModel } from '../budget/model.js';
import { yearMonthOf } from '../domain/local-date.js';
import { err, ok, type Result } from '../support/result.js';
import { parseWithSchema, type ValidationIssue } from '../support/schema.js';
import type { Digest } from './digest.js';
import { DECODE_FAILURE_CODE, type DamagedLine, type DecodeFailure } from './failures.js';
import {
  FORMAT_VERSION,
  MAX_MODULES,
  MODULE_NAME_PATTERN,
  PART_NAME_PATTERN,
  SHARED_MODULE,
  manifestSchema,
  type Manifest,
} from './manifest.js';
import { checkModel } from './model-checks.js';
import { KNOWN_MODULES, MODULE, type ModuleSupport } from './modules.js';
import { MIGRATIONS, runMigrations, type MigrationStep } from './migrations.js';
import {
  accountSettingsPartSchema,
  accountsPartSchema,
  carriedJsonSchema,
  carriedLineSchema,
  categoriesPartSchema,
  observationLineSchema,
  settingsPartSchema,
} from './part-schemas.js';
import { PART_REGISTRY, type PartKind, type PartSpec } from './parts.js';
import { stableStringify } from './stable-json.js';
import { entryText, unzipEntries, zipEntries, type ZipEntry } from './zip-bytes.js';
import { strToU8 } from 'fflate';

const MANIFEST_FILE = 'manifest.json';
const SUMMARY_FILE = 'summary.json';
const SUMMARY_PART = 'summary';

/** What follows `<module>/` in the file of a carried part. */
const CARRIED_FILE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;

/** Content of parts whose owning plan has not landed, by part name, carried through unread. */
export type CarriedParts = Readonly<Record<string, readonly unknown[]>>;

/** One file of a carried module, kept as the bytes it had. */
export interface CarriedModulePart {
  readonly name: string;
  readonly file: string;
  readonly kind: PartKind;
  readonly bytes: Uint8Array;
}

/** A module this app cannot read, kept unread so saving writes it back as it was. */
export interface CarriedModule {
  readonly version: number;
  readonly parts: readonly CarriedModulePart[];
}

/** Carried modules by name. */
export type CarriedModules = Readonly<Record<string, CarriedModule>>;

/** A module found in a file, for the log (AD-10): its name and version only. */
export interface ModuleReport {
  readonly name: string;
  readonly version: number;
  /** True when this app does not read it: unknown, or written by a newer version. */
  readonly carried: boolean;
}

/** What `encodeFolio` needs. */
export interface EncodeOptions {
  readonly digest: Digest;
  readonly appVersion?: string;
  readonly carried?: CarriedParts;
  readonly carriedModules?: CarriedModules;
}

/** What `decodeFolio` needs. */
export interface DecodeOptions {
  readonly digest: Digest;
  /** The shared parts' chain of upgrades; the real one unless a test passes its own. */
  readonly migrations?: readonly MigrationStep[];
  /** The modules this app reads and their chains; `KNOWN_MODULES` unless a test passes its own. */
  readonly modules?: Readonly<Record<string, ModuleSupport>>;
}

/** A file that opened: the model, what was carried, and any lines that were dropped. */
export interface DecodeOutcome {
  readonly model: BudgetModel;
  readonly carried: CarriedParts;
  readonly carriedModules: CarriedModules;
  readonly modules: readonly ModuleReport[];
  readonly damagedLines: readonly DamagedLine[];
}

/**
 * Write the text of one part.
 * @param spec - The part.
 * @param value - Its content: a JSON value, or the list of records for a JSONL part.
 * @returns The text.
 */
function partText(spec: PartSpec, value: unknown): string {
  if (spec.kind === 'json') {
    return `${stableStringify(value, 2)}\n`;
  }
  const records = Array.isArray(value) ? value : [];
  return records.map((record) => `${stableStringify(record, 0)}\n`).join('');
}

/**
 * What the start screen shows without loading the rest (H1.1). The open month is the month the
 * file was created in until months exist; the last closed month stays empty until close exists.
 * @param model - The model.
 * @returns The summary.
 */
function summaryOf(model: BudgetModel): unknown {
  return {
    name: model.settings.name,
    openMonth: yearMonthOf(model.settings.createdOn),
    accountCount: model.accounts.length,
    lastClosedMonth: null,
  };
}

/**
 * Turn a model into the bytes of a `.folio` file. The same input always gives the same bytes.
 * @param model - The model.
 * @param options - The digest, the app version and the carried parts.
 * @returns The file's bytes.
 * @throws {RangeError} When a carried part does not fit the schema its part expects, which is a bug.
 */
export async function encodeFolio(model: BudgetModel, options: EncodeOptions): Promise<Uint8Array> {
  const content: Record<string, unknown> = {
    settings: model.settings,
    accounts: model.accounts,
    'account-settings': model.householdAccounts,
    observations: model.observations,
    categories: model.categories,
  };
  const entries: ZipEntry[] = [];
  const parts: Manifest['parts'] = [];
  const carriedModules = options.carriedModules ?? {};
  assertCarriedModules(carriedModules);
  const add = async (
    name: string,
    module: string,
    kind: PartKind,
    file: string,
    data: string | Uint8Array,
  ): Promise<void> => {
    entries.push(
      typeof data === 'string' ? { name: file, text: data } : { name: file, bytes: data },
    );
    const bytes = typeof data === 'string' ? strToU8(data) : data;
    parts.push({ name, module, file, kind, sha256: await options.digest(bytes) });
  };
  await add(
    SUMMARY_PART,
    SHARED_MODULE,
    'json',
    SUMMARY_FILE,
    `${stableStringify(summaryOf(model), 2)}\n`,
  );
  for (const spec of PART_REGISTRY.filter((part) => !Object.hasOwn(carriedModules, part.module))) {
    const value = spec.carried ? (options.carried?.[spec.name] ?? spec.empty) : content[spec.name];
    if (spec.carried && !isValidCarried(spec, value)) {
      throw new RangeError(`Carried part ${spec.name} does not fit its schema`);
    }
    await add(spec.name, spec.module, spec.kind, spec.fileName, partText(spec, value));
  }
  for (const module of Object.keys(carriedModules).sort()) {
    for (const part of [...(carriedModules[module]?.parts ?? [])].sort((a, b) =>
      a.file < b.file ? -1 : 1,
    )) {
      await add(part.name, module, part.kind, part.file, part.bytes);
    }
  }
  const manifest: Manifest = {
    format: 'folio',
    formatVersion: FORMAT_VERSION,
    ...(options.appVersion === undefined ? {} : { appVersion: options.appVersion }),
    modules: moduleVersions(carriedModules),
    parts,
  };
  return zipEntries([
    { name: MANIFEST_FILE, text: `${stableStringify(manifest, 2)}\n` },
    ...entries,
  ]);
}

/**
 * @param carriedModules - The modules this app cannot read.
 * @returns The `modules` map to write: every module this app knows at its version, and every
 * carried one at the version it came with.
 */
function moduleVersions(carriedModules: CarriedModules): Manifest['modules'] {
  const versions: Record<string, { version: number }> = {};
  for (const [name, support] of Object.entries(KNOWN_MODULES)) {
    versions[name] = { version: support.version };
  }
  for (const [name, held] of Object.entries(carriedModules)) {
    versions[name] = { version: held.version };
  }
  return versions;
}

/**
 * @param module - A carried module's name.
 * @param file - A file the manifest lists for it.
 * @returns True when the file is in the module's own folder with a safe name.
 */
function carriedFileFits(module: string, file: string): boolean {
  const prefix = `${module}/`;
  return file.startsWith(prefix) && CARRIED_FILE_PATTERN.test(file.slice(prefix.length));
}

/**
 * @param listed - The modules a file lists.
 * @param support - The modules this app writes whether or not the file lists them.
 * @returns How many modules the file would list once saved. The limit is on this count, so a file
 * that opened can always be saved into one that opens again.
 */
function savedModuleCount(
  listed: Iterable<string>,
  support: Readonly<Record<string, ModuleSupport>>,
): number {
  return new Set([...listed, ...Object.keys(support)]).size;
}

/**
 * @param module - A carried module's name.
 * @param name - A carried part's name.
 * @returns True when the name belongs to the summary or to a part another module registers, which a
 * carried part may not take over.
 */
function isReservedName(module: string, name: string): boolean {
  return (
    name === SUMMARY_PART ||
    PART_REGISTRY.some((spec) => spec.name === name && spec.module !== module)
  );
}

/**
 * @param carriedModules - Every module offered to be carried.
 * @throws {RangeError} When a name, file or version could not have come from `decodeFolio`, or two
 * parts would share a name or a file, which is a bug.
 */
function assertCarriedModules(carriedModules: CarriedModules): void {
  if (savedModuleCount(Object.keys(carriedModules), KNOWN_MODULES) > MAX_MODULES) {
    throw new RangeError('A carried module does not fit the format');
  }
  const names = new Set<string>();
  const files = new Set<string>();
  for (const [module, held] of Object.entries(carriedModules)) {
    let fine =
      module !== SHARED_MODULE &&
      MODULE_NAME_PATTERN.test(module) &&
      Number.isSafeInteger(held.version) &&
      held.version >= 1;
    for (const part of held.parts) {
      fine =
        fine &&
        PART_NAME_PATTERN.test(part.name) &&
        !isReservedName(module, part.name) &&
        carriedFileFits(module, part.file) &&
        !names.has(part.name) &&
        !files.has(part.file);
      names.add(part.name);
      files.add(part.file);
    }
    if (!fine) {
      throw new RangeError('A carried module does not fit the format');
    }
  }
}

/**
 * @param spec - A carried part.
 * @param value - Content offered for it.
 * @returns True when every record (or the whole list) fits.
 */
function isValidCarried(spec: PartSpec, value: unknown): boolean {
  if (spec.kind === 'json') {
    return parseWithSchema(spec.schema, value).ok;
  }
  return Array.isArray(value) && value.every((line) => parseWithSchema(spec.schema, line).ok);
}

/** A parsed JSONL line, kept with its number so a damaged one can be reported. */
interface Line {
  readonly line: number;
  readonly value: unknown;
  readonly readable: boolean;
}

/**
 * @param text - The text of a JSONL part.
 * @returns Its non-blank lines, each parsed or marked unreadable.
 */
function readLines(text: string): Line[] {
  const lines: Line[] = [];
  text.split('\n').forEach((raw, index) => {
    if (raw.trim() === '') {
      return;
    }
    try {
      lines.push({ line: index + 1, value: JSON.parse(raw) as unknown, readable: true });
    } catch {
      lines.push({ line: index + 1, value: null, readable: false });
    }
  });
  return lines;
}

/** Reads only the version, so a newer format is refused even if the rest of its manifest differs. */
const versionPeekSchema = z.object({ formatVersion: z.number().int() });

const NOT_JSON: ValidationIssue = { path: '', message: 'Not valid JSON' };

/**
 * Read and validate the manifest, refusing a newer format before anything else about it.
 * @param entries - The unzipped entries.
 * @returns The manifest, or why it cannot be used.
 */
function readManifest(entries: Map<string, Uint8Array>): Result<Manifest, DecodeFailure> {
  const bytes = entries.get(MANIFEST_FILE);
  if (bytes === undefined) {
    return err({ code: DECODE_FAILURE_CODE.manifestMissing });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(entryText(bytes));
  } catch {
    return err({ code: DECODE_FAILURE_CODE.manifestInvalid });
  }
  const peeked = parseWithSchema(versionPeekSchema, parsed);
  if (peeked.ok && peeked.value.formatVersion > FORMAT_VERSION) {
    return err({
      code: DECODE_FAILURE_CODE.newerFormat,
      formatVersion: peeked.value.formatVersion,
    });
  }
  const checked = parseWithSchema(manifestSchema, parsed);
  return checked.ok ? ok(checked.value) : err({ code: DECODE_FAILURE_CODE.manifestInvalid });
}

/**
 * Check that every part the registry knows (and the summary) is present and matches its checksum.
 * @param manifest - The manifest.
 * @param entries - The unzipped entries.
 * @param digest - The digest.
 * @param carried - The modules this app does not read; their parts are not looked for here.
 * @returns The text of each part by name, or the first part that is missing or damaged.
 */
async function readParts(
  manifest: Manifest,
  entries: Map<string, Uint8Array>,
  digest: Digest,
  carried: ReadonlySet<string>,
): Promise<Result<Map<string, string>, DecodeFailure>> {
  const texts = new Map<string, string>();
  const wanted = [
    { name: SUMMARY_PART, module: SHARED_MODULE, fileName: SUMMARY_FILE },
    ...PART_REGISTRY.filter((spec) => !carried.has(spec.module)),
  ];
  for (const spec of wanted) {
    const listed = manifest.parts.find((part) => part.name === spec.name);
    const bytes = listed === undefined ? undefined : entries.get(listed.file);
    if (listed === undefined || bytes === undefined) {
      return err({ code: DECODE_FAILURE_CODE.partMissing, part: spec.name });
    }
    if (listed.module !== spec.module || listed.file !== spec.fileName) {
      return err({ code: DECODE_FAILURE_CODE.manifestInvalid });
    }
    if ((await digest(bytes)) !== listed.sha256) {
      return err({ code: DECODE_FAILURE_CODE.checksumMismatch, part: spec.name });
    }
    texts.set(spec.name, entryText(bytes));
  }
  return ok(texts);
}

/**
 * @param text - The text of a part.
 * @param kind - Its kind.
 * @returns True when it is JSON, or JSON on every non-blank line; nothing else is looked at.
 */
function isJsonText(text: string, kind: PartKind): boolean {
  try {
    if (kind === 'json') {
      JSON.parse(text);
    } else {
      for (const line of text.split('\n').filter((raw) => raw.trim() !== '')) {
        JSON.parse(line);
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Keep the parts of every module this app cannot read, as the bytes they had. Their content is
 * untrusted: it is checksummed, held to the size limits and parsed as JSON, and nothing more.
 * @param manifest - The manifest.
 * @param entries - The unzipped entries.
 * @param digest - The digest.
 * @param carried - The modules to keep.
 * @returns The carried modules, or the first part that is missing, damaged or not JSON.
 */
async function readCarriedModules(
  manifest: Manifest,
  entries: Map<string, Uint8Array>,
  digest: Digest,
  carried: ReadonlySet<string>,
): Promise<Result<CarriedModules, DecodeFailure>> {
  const modules: Record<string, CarriedModule> = {};
  for (const module of [...carried].sort()) {
    const kept: CarriedModulePart[] = [];
    for (const part of manifest.parts.filter((listed) => listed.module === module)) {
      if (!carriedFileFits(module, part.file) || isReservedName(module, part.name)) {
        return err({ code: DECODE_FAILURE_CODE.manifestInvalid });
      }
      const bytes = entries.get(part.file);
      if (bytes === undefined) {
        return err({ code: DECODE_FAILURE_CODE.partMissing, part: part.name });
      }
      if ((await digest(bytes)) !== part.sha256) {
        return err({ code: DECODE_FAILURE_CODE.checksumMismatch, part: part.name });
      }
      if (!isJsonText(entryText(bytes), part.kind)) {
        return err({
          code: DECODE_FAILURE_CODE.schemaInvalid,
          part: part.name,
          issues: [NOT_JSON],
        });
      }
      kept.push({ name: part.name, file: part.file, kind: part.kind, bytes });
    }
    modules[module] = { version: manifest.modules[module]?.version ?? 1, parts: kept };
  }
  return ok(modules);
}

/**
 * @param manifest - The manifest.
 * @param support - The modules this app reads.
 * @returns The modules the file lists that this app does not read: unknown, or newer than known.
 */
function modulesToCarry(
  manifest: Manifest,
  support: Readonly<Record<string, ModuleSupport>>,
): Set<string> {
  return new Set(
    Object.entries(manifest.modules)
      .filter(([name, listed]) => {
        const known = Object.hasOwn(support, name) ? support[name] : undefined;
        return known === undefined || listed.version > known.version;
      })
      .map(([name]) => name),
  );
}

/**
 * Open a `.folio` file from its bytes. The input is untrusted: this never throws, and every
 * failure names a part and never a value.
 * @param bytes - The file's bytes.
 * @param options - The digest and, for tests, a migration chain.
 * @returns The model with what was carried and any dropped lines, or why the file cannot be opened.
 */
export async function decodeFolio(
  bytes: Uint8Array,
  options: DecodeOptions,
): Promise<Result<DecodeOutcome, DecodeFailure>> {
  const unzipped = unzipEntries(bytes);
  if (!unzipped.ok) {
    return err({ code: DECODE_FAILURE_CODE.notAZip });
  }
  const manifest = readManifest(unzipped.value);
  if (!manifest.ok) {
    return manifest;
  }
  const support = options.modules ?? KNOWN_MODULES;
  if (savedModuleCount(Object.keys(manifest.value.modules), support) > MAX_MODULES) {
    return err({ code: DECODE_FAILURE_CODE.manifestInvalid });
  }
  const carriedNames = modulesToCarry(manifest.value, support);
  const texts = await readParts(manifest.value, unzipped.value, options.digest, carriedNames);
  if (!texts.ok) {
    return texts;
  }
  const carriedModules = await readCarriedModules(
    manifest.value,
    unzipped.value,
    options.digest,
    carriedNames,
  );
  if (!carriedModules.ok) {
    return carriedModules;
  }
  const raw = readRawParts(texts.value, carriedNames);
  if (!raw.ok) {
    return raw;
  }
  const migrated = migrateByModule(raw.value, manifest.value, options, support);
  if (!migrated.ok) {
    return migrated;
  }
  const assembled = assemble(migrated.value, carriedNames);
  if (!assembled.ok) {
    return assembled;
  }
  const modules = Object.entries(manifest.value.modules)
    .map(([name, listed]) => ({ name, version: listed.version, carried: carriedNames.has(name) }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  return ok({ ...assembled.value, carriedModules: carriedModules.value, modules });
}

/**
 * @param texts - The text of each part by name.
 * @param carriedNames - The modules this app does not read.
 * @returns The parts of the modules this app reads, parsed: JSON values, or lines for JSONL.
 */
function readRawParts(
  texts: Map<string, string>,
  carriedNames: ReadonlySet<string>,
): Result<Record<string, unknown>, DecodeFailure> {
  const raw: Record<string, unknown> = {};
  for (const spec of PART_REGISTRY.filter((part) => !carriedNames.has(part.module))) {
    const text = texts.get(spec.name) ?? '';
    if (spec.kind === 'jsonl') {
      raw[spec.name] = readLines(text);
      continue;
    }
    try {
      raw[spec.name] = JSON.parse(text) as unknown;
    } catch {
      return err({ code: DECODE_FAILURE_CODE.schemaInvalid, part: spec.name, issues: [NOT_JSON] });
    }
  }
  return ok(raw);
}

/**
 * Upgrade each module's parts with that module's own chain, so one module's step never sees
 * another's parts.
 * @param raw - The parts as read.
 * @param manifest - The manifest, for each module's version.
 * @param options - The chains.
 * @param support - The modules this app reads.
 * @returns The parts at each module's current version, or the module and version that failed.
 */
function migrateByModule(
  raw: Record<string, unknown>,
  manifest: Manifest,
  options: DecodeOptions,
  support: Readonly<Record<string, ModuleSupport>>,
): Result<Record<string, unknown>, DecodeFailure> {
  const migrated: Record<string, unknown> = {};
  for (const module of new Set(PART_REGISTRY.map((spec) => spec.module))) {
    const own = module === SHARED_MODULE ? undefined : support[module];
    const listed = manifest.modules[module];
    const plan =
      module === SHARED_MODULE
        ? {
            from: manifest.formatVersion,
            chain: options.migrations ?? MIGRATIONS,
            target: FORMAT_VERSION,
          }
        : own === undefined || listed === undefined
          ? undefined
          : { from: listed.version, chain: own.migrations, target: own.version };
    if (plan === undefined) {
      continue;
    }
    const names = PART_REGISTRY.filter((spec) => spec.module === module && spec.name in raw).map(
      (spec) => spec.name,
    );
    const result = runMigrations(
      Object.fromEntries(names.map((name) => [name, raw[name]])),
      plan.from,
      plan.chain,
      plan.target,
    );
    if (!result.ok) {
      return err({
        code: DECODE_FAILURE_CODE.migrationFailed,
        module,
        fromVersion: result.error.fromVersion,
      });
    }
    // Only the module's own parts come back, so a step cannot overwrite another module's.
    for (const name of names) {
      migrated[name] = result.value[name];
    }
  }
  return ok(migrated);
}

/**
 * @param value - A part as read.
 * @returns True when it is the list of lines `readLines` makes.
 */
function isLines(value: unknown): value is readonly Line[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'object' && item !== null && 'line' in item)
  );
}

/**
 * Validate one part, naming it in the failure.
 * @param part - The part's name.
 * @param schema - Its schema.
 * @param value - What was read.
 * @returns The validated content, or the failure.
 */
function validatePart<S extends z.ZodType>(
  part: string,
  schema: S,
  value: unknown,
): Result<z.output<S>, DecodeFailure> {
  const checked = parseWithSchema(schema, value);
  return checked.ok
    ? checked
    : err({ code: DECODE_FAILURE_CODE.schemaInvalid, part, issues: checked.error.issues });
}

/**
 * Keep the lines of a JSONL part that parse and fit the schema; each other line is dropped and
 * recorded, so one damaged record loses only itself (AD-2).
 * @param part - The part's name.
 * @param schema - The schema of one line.
 * @param value - The part as read: its numbered lines.
 * @param damaged - Where the numbers of dropped lines are recorded.
 * @returns The valid records, in file order.
 */
function keepValidLines<S extends z.ZodType>(
  part: string,
  schema: S,
  value: unknown,
  damaged: DamagedLine[],
): z.output<S>[] {
  const kept: z.output<S>[] = [];
  for (const line of isLines(value) ? value : []) {
    const checked = line.readable ? parseWithSchema(schema, line.value) : null;
    if (checked?.ok === true) {
      kept.push(checked.value);
    } else {
      damaged.push({ part, line: line.line });
    }
  }
  return kept;
}

/**
 * Validate the parts and build the model.
 * @param raw - The parts at the current version.
 * @param carriedNames - The modules this app does not read; their parts are left empty.
 * @returns The outcome, or the first part that does not fit its schema or breaks a rule.
 */
function assemble(
  raw: Record<string, unknown>,
  carriedNames: ReadonlySet<string>,
): Result<Omit<DecodeOutcome, 'carriedModules' | 'modules'>, DecodeFailure> {
  const settings = validatePart('settings', settingsPartSchema, raw['settings']);
  const accounts = validatePart('accounts', accountsPartSchema, raw['accounts']);
  const householdCarried = carriedNames.has(MODULE.household);
  const accountSettings = householdCarried
    ? ok([])
    : validatePart('account-settings', accountSettingsPartSchema, raw['account-settings']);
  const categories = householdCarried
    ? ok([])
    : validatePart('categories', categoriesPartSchema, raw['categories']);
  if (!settings.ok) {
    return settings;
  }
  if (!accounts.ok) {
    return accounts;
  }
  if (!accountSettings.ok) {
    return accountSettings;
  }
  if (!categories.ok) {
    return categories;
  }
  const carried: Record<string, readonly unknown[]> = {};
  const damagedLines: DamagedLine[] = [];
  const model: BudgetModel = {
    settings: settings.value,
    observations: keepValidLines(
      'observations',
      observationLineSchema,
      raw['observations'],
      damagedLines,
    ),
    accounts: accounts.value,
    householdAccounts: accountSettings.value,
    categories: categories.value,
  };
  const broken = [...checkModel(model, { household: !householdCarried }).entries()][0];
  if (broken !== undefined) {
    return err({ code: DECODE_FAILURE_CODE.schemaInvalid, part: broken[0], issues: broken[1] });
  }
  for (const spec of PART_REGISTRY.filter(
    (part) => part.carried && !carriedNames.has(part.module),
  )) {
    const value = raw[spec.name];
    if (spec.kind === 'json') {
      const list = validatePart(spec.name, carriedJsonSchema, value);
      if (!list.ok) {
        return list;
      }
      carried[spec.name] = list.value;
      continue;
    }
    carried[spec.name] = keepValidLines(spec.name, carriedLineSchema, value, damagedLines);
  }
  return ok({ model, carried, damagedLines });
}
