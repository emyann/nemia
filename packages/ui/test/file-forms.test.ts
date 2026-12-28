/**
 * What the file reader's pure helpers say beyond their contract (`contracts/file-form.contract.ts`): when bytes read as text, and the glyph
 * and word of a file's row in a tree.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { dottedExtensionOf, extensionOf, textOfBytes, treeWordOf } from '../src/facts/fileForms.ts';

const bytes = (...values: number[]) => Uint8Array.from(values);

describe('textOfBytes: bytes are text when they hold no NUL and are UTF-8', () => {
  test('UTF-8 text is its string, and an empty file is empty text', () => {
    assert.equal(textOfBytes(new TextEncoder().encode('héllo\n')), 'héllo\n');
    assert.equal(textOfBytes(bytes()), '');
  });
  test('a NUL byte, or bytes that are not UTF-8, are not text', () => {
    assert.equal(textOfBytes(bytes(0x61, 0x00, 0x62)), null);
    assert.equal(textOfBytes(bytes(0xc3, 0x28)), null);
  });
  test('a leading byte order mark is taken off', () => {
    assert.equal(textOfBytes(bytes(0xef, 0xbb, 0xbf, 0x61)), 'a');
  });
});

describe('extensionOf and dottedExtensionOf: from the last dot, none for a dot file', () => {
  test('a name with an extension', () => {
    assert.equal(extensionOf('Shot.PNG'), 'png');
    assert.equal(dottedExtensionOf('a.tar.gz'), '.gz');
  });
  test('a name with no dot after its first character has none', () => {
    assert.equal(extensionOf('.env'), '');
    assert.equal(dottedExtensionOf('Makefile'), '');
  });
  test("a path's is its last part's: a dot in a folder's name, or first in the file's, is none", () => {
    assert.equal(dottedExtensionOf('packages/web/v1.2/fixtures/Makefile'), '');
    assert.equal(extensionOf('packages/web/v1.2/fixtures/Makefile'), '');
    assert.equal(dottedExtensionOf('apps/web/.env'), '');
    assert.equal(dottedExtensionOf('packages/v1.2/notes.md'), '.md');
  });
});

describe('treeWordOf: the glyph and word of a file in a tree, from its name and stored type', () => {
  test('a picture type is a picture, whatever its name', () => {
    assert.deepEqual(treeWordOf('a.bin', 'image/png'), { glyph: 'picture', word: 'picture' });
  });
  test('markdown, highlighted text and plain text, then anything else', () => {
    assert.deepEqual(treeWordOf('notes.md', 'application/octet-stream'), { glyph: 'doc', word: 'markdown' });
    assert.deepEqual(treeWordOf('page.css', null), { glyph: 'code', word: 'text' });
    assert.deepEqual(treeWordOf('run.log', null), { glyph: 'code', word: 'text' });
    assert.deepEqual(treeWordOf('data.bin', null), { glyph: 'doc', word: 'file' });
  });
});
