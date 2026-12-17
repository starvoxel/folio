// ------------------------------
// file-purpose.test.ts
//
// Author: Starvoxel AI Agent - 2026-12-17
//
// Copyright (c) Starvoxel. All rights reserved.
// ------------------------------

import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

import folio from '../../tools/eslint/folio-plugin.js';

const linter = new Linter();
const config = [
  { plugins: { folio }, rules: { 'folio/file-purpose': ['error', { max: 3 }] } },
] as unknown as Linter.Config[];

const header = [
  '// ------------------------------',
  '// sample.js',
  '//',
  '// Author: Someone - 2026-01-01',
  '//',
  '// Copyright (c) Company. All rights reserved.',
  '// ------------------------------',
  '',
].join('\n');

/**
 * Lint a source snippet with the file-purpose rule alone.
 * @param body - The source text after the header's blank line.
 * @param withHeader - Whether to put the header block first.
 * @returns The messages the rule reported.
 */
function lint(body: string, withHeader = true): string[] {
  const code = withHeader ? `${header}\n${body}` : body;
  return linter.verify(code, config, 'sample.js').map((message) => message.message);
}

const block = (count: number): string =>
  `/**\n${Array.from({ length: count }, (_, i) => ` * line ${String(i)}`).join('\n')}\n */`;

describe('filePurpose', () => {
  describe('validPurpose', () => {
    it('allowsOneLine', () => {
      expect(lint('/** What this file holds. */\n\nconst a = 1;')).toEqual([]);
    });

    it('allowsThreeLines', () => {
      expect(lint(`${block(3)}\n\nconst a = 1;`)).toEqual([]);
    });

    it('allowsTagsAfterTheDescription', () => {
      expect(lint('/**\n * What this file holds.\n * @module sample\n */\n\nconst a = 1;')).toEqual(
        [],
      );
    });
  });

  describe('windowsLineEndings', () => {
    it('allowsAValidPurpose', () => {
      const code = `${header}\n/** What this file holds. */\n\nconst a = 1;`.replaceAll(
        '\n',
        '\r\n',
      );
      expect(linter.verify(code, config, 'sample.js')).toEqual([]);
    });
  });

  describe('missingPurpose', () => {
    it('flagsCodeRightAfterTheHeader', () => {
      expect(lint('const a = 1;')).toEqual([expect.stringContaining('no purpose comment')]);
    });

    it('flagsAnEmptyFile', () => {
      expect(lint('')).toEqual([expect.stringContaining('no purpose comment')]);
    });

    it('flagsAFileWithoutTheHeader', () => {
      expect(lint('/** What this file holds. */\n\nconst a = 1;', false)).toEqual([
        expect.stringContaining('no purpose comment'),
      ]);
    });

    it('flagsALineCommentInsteadOfJsdoc', () => {
      expect(lint('// What this file holds.\n\nconst a = 1;')).toEqual([
        expect.stringContaining('no purpose comment'),
      ]);
    });

    it('flagsAPlainBlockComment', () => {
      expect(lint('/* What this file holds. */\n\nconst a = 1;')).toEqual([
        expect.stringContaining('no purpose comment'),
      ]);
    });

    it('flagsACommentThatStartsLater', () => {
      expect(lint('\n/** What this file holds. */\n\nconst a = 1;')).toEqual([
        expect.stringContaining('no purpose comment'),
      ]);
    });
  });

  describe('attachedPurpose', () => {
    it('flagsACommentDirectlyAboveCode', () => {
      expect(lint('/** What this holds. */\nconst a = 1;')).toEqual([
        expect.stringContaining('blank line'),
      ]);
    });
  });

  describe('longPurpose', () => {
    it('flagsFourLines', () => {
      expect(lint(`${block(4)}\n\nconst a = 1;`)).toEqual([
        expect.stringContaining('4 lines; it must be 1 to 3'),
      ]);
    });

    it('flagsAnEmptyDescription', () => {
      expect(lint('/**\n * @module sample\n */\n\nconst a = 1;')).toEqual([
        expect.stringContaining('0 lines; it must be 1 to 3'),
      ]);
    });
  });
});
