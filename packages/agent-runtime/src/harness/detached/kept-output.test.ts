/**
 * The files a bounded output is kept in (`kept-output.ts`), on real files with small bounds: what the writer leaves on disk, what a read
 * finds across the parts, and what a new attempt removes. Where a part is closed is proved (`contracts/output-part-cut.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { keptRead, keptWriter, outputCleared, partsListed, partsOpened, streamIn } from './kept-output.ts';

const BOUNDS = { least: 20, most: 30 };

/** A new folder's output: its first part's path, its parts as `[position, text]`, and all it keeps. */
const world = () => {
  const file = path.join(scratch('ae-kept-'), 'ae_t_1.stdout');
  const parts = () => partsListed(file).map((part) => [part.at, fs.readFileSync(part.file, 'utf8')] as const);
  const kept = () => streamIn({ file, bounded: true });
  const range = () => keptRead({ file, bounded: true }, (held) => held);
  return { file, parts, kept, range };
};

/** Forty numbered lines of eight bytes. */
const LINES = Array.from({ length: 40 }, (_, i) => `line ${String(i).padStart(2, '0')}\n`);

describe('what a writer leaves of a bounded output', () => {
  test('however it is chunked, the newest two parts, which join into the end of what was written, each opened at its line', () => {
    const all = LINES.join('');
    for (const size of [1, 7, 8, 33, 1000]) {
      const { file, parts, kept, range } = world();
      const writer = keptWriter(file, BOUNDS);
      for (let at = 0; at < all.length; at += size) writer.write(all.slice(at, at + size));
      writer.end(() => {});
      const left = parts();
      assert.equal(left.length, 2, `chunks of ${size}`);
      for (const [at, text] of left) {
        assert.equal(all.slice(at, at + text.length), text, 'the bytes at its position');
        assert.ok(text.startsWith('line ') && text.length <= BOUNDS.most, text);
      }
      const first = left[0]?.[0] ?? 0;
      assert.deepEqual([kept(), range()], [all.slice(first), { first, size: all.length }]);
    }
  });

  test('a line longer than a part is cut, with nothing lost between two parts', () => {
    const { file, parts } = world();
    const long = Array.from({ length: 50 }, (_, i) => String(i % 10)).join('');
    keptWriter(file, BOUNDS).write(long);
    assert.deepEqual(parts(), [
      [0, long.slice(0, 30)],
      [30, long.slice(30)],
    ]);
  });

  test('a writer opened again goes on from the newest part, and one left by a crash beside the two is removed at the next cut', () => {
    const { file, parts, kept } = world();
    fs.writeFileSync(file, 'a'.repeat(24));
    fs.writeFileSync(`${file}.24`, 'b'.repeat(24));
    fs.writeFileSync(`${file}.48`, 'c'.repeat(10));
    const writer = keptWriter(file, BOUNDS);
    writer.write('d'.repeat(9));
    assert.equal(parts().at(-1)?.[1], 'c'.repeat(10) + 'd'.repeat(9), 'the same part, still open');
    writer.write('\nnext');
    assert.deepEqual(
      parts().map(([at]) => at),
      [48, 68],
    );
    assert.equal(kept(), `${'c'.repeat(10)}${'d'.repeat(9)}\nnext`);
  });

  test('a write that fails is dropped, and one after the end writes nothing', () => {
    const { file, kept } = world();
    const gone = keptWriter(path.join(path.dirname(file), 'no-folder', 'ae_t_1.log'), BOUNDS);
    gone.write('lost');
    const writer = keptWriter(file, BOUNDS);
    writer.write('one\n');
    writer.end(() => {});
    writer.write('late\n');
    assert.equal(kept(), 'one\n');
  });
});

describe('what a read finds', () => {
  test('a file kept whole is read alone, whatever stands beside it', () => {
    const { file } = world();
    fs.writeFileSync(file, 'one\n');
    fs.writeFileSync(`${file}.4`, 'two\n');
    assert.equal(streamIn({ file, bounded: false }), 'one\n');
    assert.equal(streamIn({ file, bounded: true }, 6), 'e\ntwo\n', 'its last bytes, across two parts');
  });

  test('nothing for an output that was never written', () => {
    const { file } = world();
    assert.deepEqual([streamIn({ file, bounded: true }), streamIn({ file, bounded: false })], [undefined, undefined]);
  });

  test('a part removed after its listing leaves no hole: those after it alone are read', () => {
    for (const [removed, left] of [
      [0, [4, 8]],
      [1, [8]],
      [2, []],
    ] as const) {
      const { file } = world();
      for (const end of ['', '.4', '.8']) fs.writeFileSync(`${file}${end}`, 'one\n');
      const listed = partsListed(file);
      fs.rmSync(listed[removed]?.file ?? '');
      const open = partsOpened(listed);
      for (const { fd } of open) fs.closeSync(fd);
      assert.deepEqual(
        open.map(({ at }) => at),
        left,
      );
    }
  });
});

test('a start removes the output of the attempts before the last five, and its own, and no other file', () => {
  const dir = scratch('ae-kept-');
  const names = [1, 2, 3, 6, 7].flatMap((n) => [`ae_t_${n}.json`, `ae_t_${n}.log.70`, `ae_t_${n}.stdout`, `ae_t_${n}.stderr.9`]);
  const others = ['ae_t_1_1.stdout', 'ae_t_1_2.log', 'ae_t2_1.stdout', 'ae_t_1.stdout.old'];
  for (const name of [...names, ...others]) fs.writeFileSync(path.join(dir, name), '');
  outputCleared(dir, 'ae_t_7', 7);
  const outputs = names.filter((name) => !name.endsWith('.json'));
  const removed = outputs.filter((name) => ['ae_t_1.', 'ae_t_2.', 'ae_t_7.'].some((run) => name.startsWith(run)));
  assert.deepEqual(fs.readdirSync(dir).sort(), [...names, ...others].filter((name) => !removed.includes(name)).sort());
});
