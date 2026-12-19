// ------------------------------
// text-decoding.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

/**
 * Turns the bytes of a CSV into text: UTF-8 with or without a byte-order mark, else Windows-1252.
 * Hand-written because core's `lib` has no `TextDecoder`.
 */

import { err, ok, type Result } from '../../../support/result.js';
import { IMPORT_FAILURE_CODE, importFailure, type ImportFailure } from './import-failures.js';
import { MAX_CSV_BYTES } from './import-limits.js';

const UTF8_BOM = [0xef, 0xbb, 0xbf] as const;

// `String.fromCharCode` takes its units as arguments, so they are passed in bounded chunks.
const CHUNK_UNITS = 8192;

const UTF8_SHAPES = [
  { mask: 0xe0, marker: 0xc0, length: 2, minimum: 0x80 },
  { mask: 0xf0, marker: 0xe0, length: 3, minimum: 0x800 },
  { mask: 0xf8, marker: 0xf0, length: 4, minimum: 0x10000 },
] as const;

// Windows-1252 differs from Latin-1 only in 0x80 to 0x9F. The five unassigned bytes map to the
// matching C1 control, as the WHATWG encoding standard does.
const WINDOWS_1252_HIGH = [
  0x20ac, 0x81, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039,
  0x0152, 0x8d, 0x017d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc,
  0x2122, 0x0161, 0x203a, 0x0153, 0x9d, 0x017e, 0x0178,
] as const;

/**
 * Decode CSV bytes. A file over the size limit, or one holding a NUL byte (UTF-16 or binary), is
 * refused before any text is built.
 * @param bytes - The file's contents.
 * @returns The text, without a byte-order mark, or why the file is not a text CSV.
 */
export function decodeCsvBytes(bytes: Uint8Array): Result<string, ImportFailure> {
  if (bytes.length > MAX_CSV_BYTES) {
    return err(importFailure(IMPORT_FAILURE_CODE.tooLarge));
  }
  if (bytes.includes(0)) {
    return err(importFailure(IMPORT_FAILURE_CODE.notText));
  }
  const hasBom = UTF8_BOM.every((value, index) => bytes[index] === value);
  const body = hasBom ? bytes.subarray(UTF8_BOM.length) : bytes;
  const utf8 = decodeUtf8(body);
  if (utf8 !== null) {
    return ok(utf8);
  }
  // A byte-order mark promises UTF-8, so invalid bytes after one are not a Windows-1252 file.
  return hasBom ? err(importFailure(IMPORT_FAILURE_CODE.notText)) : ok(decodeWindows1252(body));
}

/**
 * Decode strict UTF-8: no overlong forms, surrogates or code points above U+10FFFF.
 * @param bytes - The bytes, with no byte-order mark.
 * @returns The text, or null when the bytes are not valid UTF-8.
 */
function decodeUtf8(bytes: Uint8Array): string | null {
  const units: number[] = [];
  const chunks: string[] = [];
  let index = 0;
  while (index < bytes.length) {
    const decoded = decodeUtf8CodePoint(bytes, index);
    if (decoded === null) {
      return null;
    }
    const [codePoint, length] = decoded;
    if (codePoint > 0xffff) {
      const offset = codePoint - 0x10000;
      units.push(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff));
    } else {
      units.push(codePoint);
    }
    index += length;
    if (units.length >= CHUNK_UNITS) {
      chunks.push(String.fromCharCode(...units));
      units.length = 0;
    }
  }
  chunks.push(String.fromCharCode(...units));
  return chunks.join('');
}

/**
 * Read one UTF-8 sequence.
 * @param bytes - The bytes.
 * @param start - Where the sequence starts.
 * @returns The code point and the sequence's length, or null when it is invalid.
 */
function decodeUtf8CodePoint(bytes: Uint8Array, start: number): readonly [number, number] | null {
  const lead = bytes[start] ?? 0;
  if (lead < 0x80) {
    return [lead, 1];
  }
  const shape = UTF8_SHAPES.find((candidate) => (lead & candidate.mask) === candidate.marker);
  if (shape === undefined) {
    return null;
  }
  let codePoint = lead & ~shape.mask & 0xff;
  for (let offset = 1; offset < shape.length; offset += 1) {
    const next = bytes[start + offset];
    if (next === undefined || (next & 0xc0) !== 0x80) {
      return null;
    }
    codePoint = (codePoint << 6) | (next & 0x3f);
  }
  const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff;
  if (codePoint < shape.minimum || codePoint > 0x10ffff || isSurrogate) {
    return null;
  }
  return [codePoint, shape.length];
}

/**
 * Decode Windows-1252, which maps every byte, so it cannot fail.
 * @param bytes - The bytes.
 * @returns The text.
 */
function decodeWindows1252(bytes: Uint8Array): string {
  const chunks: string[] = [];
  for (let start = 0; start < bytes.length; start += CHUNK_UNITS) {
    const units = Array.from(bytes.subarray(start, start + CHUNK_UNITS), (byte) =>
      byte >= 0x80 && byte <= 0x9f ? (WINDOWS_1252_HIGH[byte - 0x80] ?? byte) : byte,
    );
    chunks.push(String.fromCharCode(...units));
  }
  return chunks.join('');
}
