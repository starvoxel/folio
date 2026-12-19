// ------------------------------
// text-decoding.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { strToU8 } from 'fflate';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { IMPORT_FAILURE_CODE } from './import-failures.js';
import { MAX_CSV_BYTES } from './import-limits.js';
import { decodeCsvBytes } from './text-decoding.js';

const BOM = [0xef, 0xbb, 0xbf];

describe('decodeCsvBytes', () => {
  describe('utf8WithoutBom', () => {
    it('returnsTheText', () => {
      expect(decodeCsvBytes(strToU8('Café,€5'))).toEqual({ ok: true, value: 'Café,€5' });
    });
  });

  describe('utf8WithBom', () => {
    it('dropsTheBom', () => {
      const bytes = new Uint8Array([...BOM, ...strToU8('Date')]);
      expect(decodeCsvBytes(bytes)).toEqual({ ok: true, value: 'Date' });
    });
  });

  describe('fourByteSequence', () => {
    it('returnsASurrogatePair', () => {
      expect(decodeCsvBytes(strToU8('a😀b'))).toEqual({ ok: true, value: 'a😀b' });
    });
  });

  describe('windows1252Bytes', () => {
    it('decodesTheHighRange', () => {
      // "Café €" in Windows-1252: é is 0xE9 and € is 0x80, neither valid UTF-8 here.
      const bytes = new Uint8Array([0x43, 0x61, 0x66, 0xe9, 0x20, 0x80]);
      expect(decodeCsvBytes(bytes)).toEqual({ ok: true, value: 'Café €' });
    });
  });

  describe('overlongUtf8', () => {
    it('fallsBackToWindows1252', () => {
      const bytes = new Uint8Array([0xc0, 0xaf]);
      expect(decodeCsvBytes(bytes)).toEqual({ ok: true, value: 'À¯' });
    });
  });

  describe('invalidBytesAfterBom', () => {
    it('returnsNotText', () => {
      const bytes = new Uint8Array([...BOM, 0xe9]);
      expect(decodeCsvBytes(bytes)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.notText },
      });
    });
  });

  describe('nulByte', () => {
    it('returnsNotText', () => {
      const utf16 = new Uint8Array([0xff, 0xfe, 0x44, 0x00]);
      expect(decodeCsvBytes(utf16)).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.notText },
      });
    });
  });

  describe('overSizeLimit', () => {
    it('returnsTooLarge', () => {
      expect(decodeCsvBytes(new Uint8Array(MAX_CSV_BYTES + 1).fill(0x41))).toEqual({
        ok: false,
        error: { code: IMPORT_FAILURE_CODE.tooLarge },
      });
    });
  });

  describe('emptyInput', () => {
    it('returnsEmptyText', () => {
      expect(decodeCsvBytes(new Uint8Array())).toEqual({ ok: true, value: '' });
    });
  });

  describe('anyUnicodeText', () => {
    it('roundTripsThroughUtf8', () => {
      fc.assert(
        fc.property(fc.string({ unit: 'grapheme' }), (text) => {
          const clean = text.split('\u0000').join('');
          expect(decodeCsvBytes(strToU8(clean))).toEqual({ ok: true, value: clean });
        }),
      );
    });
  });
});
