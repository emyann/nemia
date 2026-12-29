/**
 * The pictures handed to a run, read off its inputs folder (`pictures.store.ts`): what a first step is shown of them, on a harness that
 * shows pictures, and none on one that does not, nor on a step that waits on another or resumes a session.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { handedPictures, picturesFiled } from './pictures.store.ts';

/** A PNG's first bytes: its signature, then an IHDR of `w` by `h`. */
const png = (w: number, h: number) => {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};

describe('what a first step is shown of the pictures handed to its run', () => {
  const dir = scratch('nemia-pictures-');
  fs.writeFileSync(path.join(dir, 'shot.png'), png(800, 600));
  fs.writeFileSync(path.join(dir, 'logo.svg'), '<svg/>');
  fs.writeFileSync(path.join(dir, 'notes.md'), '# notes\n');
  const names = ['shot.png', 'logo.svg', 'notes.md'];
  test('a file is a picture by its name, read with its size', () => {
    assert.deepEqual(
      handedPictures(dir, names).map((p) => [p.name, p.type, p.bytes]),
      [
        ['shot.png', 'image/png', 33],
        ['logo.svg', null, 6],
      ],
    );
  });
  test('on Claude Code, a first step is shown the PNG and held the SVG for its format', () => {
    const filed = picturesFiled({ after: [] }, false, dir, names);
    assert.deepEqual(filed?.pictures, [{ path: path.join(dir, 'shot.png'), mediaType: 'image/png' }]);
    assert.deepEqual(filed?.held, [{ name: 'logo.svg', reason: 'format' }]);
  });
  test('on Codex, both are held for its harness', () => {
    const filed = picturesFiled({ after: [], harness: 'codex' }, false, dir, names);
    assert.deepEqual([filed?.pictures, filed?.held.map((h) => h.reason)], [[], ['harness', 'harness']]);
  });
  test('a step that waits on another, or resumes a session, is shown none and told nothing', () => {
    assert.equal(picturesFiled({ after: ['plan'] }, false, dir, names), undefined);
    assert.equal(picturesFiled({ after: [] }, true, dir, names), undefined);
  });
});

describe("a run handed another is shown that run's pictures after its own, and its inputs are named by run", () => {
  const own = scratch('wf-pictures-own-');
  const other = scratch('wf-pictures-handed-');
  fs.writeFileSync(path.join(other, 'drawing.png'), png(640, 480));
  fs.writeFileSync(path.join(own, 'mine.png'), png(10, 10));
  const handed = [{ run: 'earlier', inputs: other, inputFiles: ['drawing.png', 'notes.md'] }];
  test("with none of its own, a first step is shown the handed run's picture, named by run", () => {
    const filed = picturesFiled({ after: [] }, false, own, undefined, handed);
    assert.deepEqual(filed?.pictures, [{ path: path.join(other, 'drawing.png'), mediaType: 'image/png' }]);
    assert.deepEqual(filed?.shown, ['earlier/drawing.png']);
  });
  test('with its own, they come first', () => {
    const filed = picturesFiled({ after: [] }, false, own, ['mine.png'], handed);
    assert.deepEqual(filed?.shown, ['mine.png', 'earlier/drawing.png']);
  });
  test('a step that waits on another is shown none of them', () => {
    assert.equal(picturesFiled({ after: ['plan'] }, false, own, undefined, handed), undefined);
  });
});
