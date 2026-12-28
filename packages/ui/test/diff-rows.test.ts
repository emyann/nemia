/**
 * What the board decides of a diff before it is drawn (`src/facts/diffRows.ts`): the words that changed inside a line, a removed line
 * paired with the line that replaced it, and a file's unified diff as numbered rows. The laws of `contracts/diff-rows.contract.ts` are
 * run on real lines here (the verifier runs out of work on string folds, so they are held by running them), beside what no law reaches:
 * the threshold under which a pair lights nothing, the fewest lit words, and a long paragraph that lights only the phrases that changed.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { markedRowsSpec, unifiedRowsSpec, wordMarksSpec, type DiffRow, type Segment } from '../contracts/diff-rows.contract.ts';
import { markedRows, unifiedRows, wordMarks } from '../src/facts/diffRows.ts';

/** The names of the laws of `ensures` that `output` breaks on `input`. */
function brokenBy<I extends unknown[], O>(ensures: Record<string, unknown>, input: I, output: O) {
  return Object.entries(ensures)
    .filter(([, law]) => !(holds(law as never) as (run: { input: I; output: O }) => boolean)({ input, output }))
    .map(([name]) => name);
}

/** The text of `words` that is lit, each lit run apart. */
const litOf = (words: readonly Segment[]) => words.filter((word) => word.changed).map((word) => word.text);

/** A row of `kind` with `text` and no lit word. */
const row = (kind: DiffRow['kind'], text: string, was: number | null = null, now: number | null = null) =>
  ({ kind, was, now, words: [{ text, changed: false }] }) satisfies DiffRow;

/** The text of a row. */
const textOf = (r: DiffRow) => r.words.map((word) => word.text).join('');

const LONG = "Run the typecheck and the lint of what you changed, and nothing else: the tests are CI's, on the commit your check pushed. ";

describe('wordMarks: the words a changed line changed', () => {
  test('a phrase added to a line and one taken off it are lit, and only they', () => {
    const marks = wordMarks(`${LONG}Take no picture of a page and run no e2e: CI visits every`, `${LONG}Take no picture of a page.`);
    assert.deepEqual(litOf(marks.was), [' and run no e2e: CI visits every']);
    assert.deepEqual(litOf(marks.now), ['.']);
  });

  test('a long paragraph that changes two phrases lights two runs on each side, not the line', () => {
    const words = Array.from({ length: 120 }, (_, i) => `word${i}`);
    const was = words.join(' ');
    const now = words.map((w, i) => (i === 10 ? 'first' : i === 11 ? 'second' : i === 90 ? 'third' : w)).join(' ');
    const marks = wordMarks(was, now);
    assert.deepEqual(litOf(marks.was), ['word10 word11', 'word90']);
    assert.deepEqual(litOf(marks.now), ['first second', 'third']);
  });

  test('a line rewritten, which shares under half of its longer side, or nothing at all, lights nothing', () => {
    for (const [was, now] of [
      ['opus', 'sonnet'],
      ['the cat sat', 'a dog ran far away'],
      ['', 'added'],
    ] as const) {
      const marks = wordMarks(was, now);
      assert.deepEqual([...litOf(marks.was), ...litOf(marks.now)], [], `${was} -> ${now}`);
    }
  });

  test('a line against itself lights nothing, and a changed word is lit whole', () => {
    assert.deepEqual(litOf(wordMarks('same line', 'same line').now), []);
    const marks = wordMarks('use the opus model here', 'use the sonnet model here');
    assert.deepEqual([litOf(marks.was), litOf(marks.now)], [['opus'], ['sonnet']]);
  });

  test("the contract's laws hold on real pairs", () => {
    const pairs: [string, string][] = [
      ['use the opus model here', 'use the sonnet model here'],
      [`${LONG}and run no e2e`, LONG],
      ['- item one', '- item two'],
      ['  indented  ', '  indented, now'],
      ['', ''],
      ['same', 'same'],
      ['abc', 'xyz'],
      ['a, b, c', 'c, b, a'],
    ];
    for (const [was, now] of pairs)
      assert.deepEqual(brokenBy(wordMarksSpec.ensures, [was, now], wordMarks(was, now)), [], `${was} -> ${now}`);
  });
});

describe('markedRows: a removed line paired with the line that replaced it', () => {
  test('two removed lines then one added line pair only the first removed line', () => {
    const rows = [
      row('removed', 'the quick brown fox jumps over', 1),
      row('removed', 'something else entirely different', 2),
      row('added', 'the quick brown cat jumps over', null, 1),
    ];
    const marked = markedRows(rows);
    assert.deepEqual([litOf(marked[0]?.words ?? []), litOf(marked[1]?.words ?? []), litOf(marked[2]?.words ?? [])], [['fox'], [], ['cat']]);
    assert.deepEqual(brokenBy(markedRowsSpec.ensures, [rows], marked), []);
  });

  test('an added line with no removed line before it, and a kept line, light nothing', () => {
    const rows = [row('context', 'kept line', 1, 1), row('added', 'a new line', null, 2), row('context', 'kept again', 2, 3)];
    const marked = markedRows(rows);
    assert.deepEqual(
      marked.flatMap((r) => litOf(r.words)),
      [],
    );
    assert.deepEqual(brokenBy(markedRowsSpec.ensures, [rows], marked), []);
  });

  test('each run of removed lines pairs with the run of added lines that follows it, one to one', () => {
    const rows = [
      row('removed', 'alpha beta gamma delta', 1),
      row('removed', 'one two three four five', 2),
      row('added', 'alpha beta gamma epsilon', null, 1),
      row('added', 'one two three four six', null, 2),
      row('context', 'kept', 3, 3),
      row('removed', 'last line to change here', 4),
      row('added', 'last line to alter here', null, 4),
    ];
    const marked = markedRows(rows);
    assert.deepEqual(
      marked.map((r) => litOf(r.words)),
      [['delta'], ['five'], ['epsilon'], ['six'], [], ['change'], ['alter']],
    );
    assert.deepEqual(brokenBy(markedRowsSpec.ensures, [rows], marked), []);
  });
});

describe("unifiedRows: a file's diff as numbered rows", () => {
  const lines = [
    'diff --git a/package.json b/package.json',
    '--- a/package.json',
    '+++ b/package.json',
    '@@ -1 +1 @@',
    '-{"a":1}',
    '+{"a":2}',
    ' }',
  ];

  test("a header is meta, a hunk's header a hunk, and each line a row with its mark taken out of its text and its numbers", () => {
    const rows = unifiedRows(lines);
    assert.deepEqual(
      rows.map((r) => r.kind),
      ['meta', 'meta', 'meta', 'hunk', 'removed', 'added', 'context'],
    );
    assert.deepEqual(
      rows.map((r) => [r.was, r.now]),
      [
        [null, null],
        [null, null],
        [null, null],
        [null, null],
        [1, null],
        [null, 1],
        [2, 2],
      ],
    );
    assert.equal(textOf(rows[4]), '{"a":1}');
    assert.equal(textOf(rows[5]), '{"a":2}');
    assert.deepEqual(brokenBy(unifiedRowsSpec.ensures, [lines], rows), []);
  });

  test('a hunk sets where the numbers start, and a Markdown item removed keeps its own dash', () => {
    const rows = unifiedRows(['@@ -40,3 +52,3 @@ context', ' keep', '-- item', '+- other', ' end']);
    assert.deepEqual(
      rows.map((r) => [r.kind, r.was, r.now, textOf(r)]),
      [
        ['hunk', null, null, '@@ -40,3 +52,3 @@ context'],
        ['context', 40, 52, 'keep'],
        ['removed', 41, null, '- item'],
        ['added', null, 53, '- other'],
        ['context', 42, 54, 'end'],
      ],
    );
  });

  test('a removed line whose text opens with two dashes is a removed row inside a hunk, and the numbers go on', () => {
    const rows = unifiedRows(['@@ -1,2 +1,1 @@', '--- note', ' kept']);
    assert.deepEqual(
      rows.map((r) => [r.kind, r.was, r.now]),
      [
        ['hunk', null, null],
        ['removed', 1, null],
        ['context', 2, 1],
      ],
    );
    assert.equal(textOf(rows[1]), '-- note');
    const added = unifiedRows(['@@ -1 +1,2 @@', ' kept', '+++ x']);
    assert.deepEqual([added[2]?.kind, added[2]?.now], ['added', 2]);
  });

  test('a line no kind claims, and a no-newline note, are meta rows with no numbers; an empty line is kept', () => {
    const all = [
      'index 1111111..2222222 100644',
      '@@ -1,3 +1,3 @@ {',
      ' "name": "app",',
      '-  "test": "node --test"',
      '+  "test": "node --test test/"',
      '',
      '\\ No newline at end of file',
      'rename from test/a.test.ts',
      'Binary files a/logo.png and b/logo.png differ',
    ];
    const rows = unifiedRows(all);
    assert.deepEqual(
      rows.map((r) => r.kind),
      ['meta', 'hunk', 'context', 'removed', 'added', 'context', 'meta', 'meta', 'meta'],
    );
    assert.deepEqual([rows[6]?.was, rows[6]?.now], [null, null]);
    assert.deepEqual(brokenBy(unifiedRowsSpec.ensures, [all], rows), []);
  });
});
