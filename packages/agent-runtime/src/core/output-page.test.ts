/** The bytes of a page of a stream (`output-page.ts`), which its contract leaves to a test: pages joined are the stream, byte for byte. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { outputPageIn, outputWindowOf, type OutputPageAsk } from './output-page.ts';

/** What a read of `stream` asking `ask` answers, as a runner reads it: its window alone. */
const read = (stream: Uint8Array, ask: OutputPageAsk) => {
  const { at, length } = outputWindowOf(stream.length, ask);
  return outputPageIn(stream.subarray(at, at + length), at, stream.length, ask);
};

/** The text of every page of `stream` read back from its end, in the stream's order. */
const readBack = (stream: Uint8Array, lines: number, bytes: number) => {
  const pages: string[] = [];
  for (let before = stream.length; before > 0;) {
    const page = read(stream, { before, lines, bytes });
    assert.ok(page.from < before && page.to === before, `${page.from}..${page.to} gets on from ${before}`);
    pages.unshift(page.text);
    before = page.from;
  }
  return pages;
};

/** The text of every page of `stream` read on from its start. */
const readOn = (stream: Uint8Array, lines: number, bytes: number) => {
  const pages: string[] = [];
  for (let from = 0; from < stream.length;) {
    const page = read(stream, { from, lines, bytes });
    assert.ok(page.from === from && page.to > from, `${page.from}..${page.to} gets on from ${from}`);
    pages.push(page.text);
    from = page.to;
  }
  return pages;
};

const STREAMS = {
  'lines that all end': 'one\ntwo\n\nfour\n',
  'a last line with no line end': 'one\ntwo\nthree',
  'a line longer than the window': `short\n${'long '.repeat(20)}\nshort\n`,
  'characters of two, three and four bytes': `é€😀\n${'😀€é'.repeat(9)}\n\u{FEFF}é😀`,
};

describe('the pages of a stream, joined, are the stream', () => {
  for (const [name, text] of Object.entries(STREAMS))
    test(name, () => {
      const stream = new TextEncoder().encode(text);
      for (const bytes of [4, 5, 7, 11, 1000])
        for (const lines of [1, 2, 50]) {
          assert.equal(readBack(stream, lines, bytes).join(''), text, `back, ${lines} lines of ${bytes} bytes`);
          assert.equal(readOn(stream, lines, bytes).join(''), text, `on, ${lines} lines of ${bytes} bytes`);
        }
    });
});

describe('where a page is read', () => {
  const stream = new TextEncoder().encode('one\ntwo\nthree\n');
  for (const [name, ask, page] of [
    ['the last lines where no place is named', { lines: 2, bytes: 100 }, { text: 'two\nthree\n', from: 4, to: 14, size: 14 }],
    ['whole lines alone, where the window starts inside one', { lines: 9, bytes: 8 }, { text: 'three\n', from: 8, to: 14, size: 14 }],
    ['a place past the end is the end, read on', { from: 99, lines: 1, bytes: 9 }, { text: '', from: 14, to: 14, size: 14 }],
    ['a place past the end is the end, read back', { before: 99, lines: 1, bytes: 9 }, { text: 'three\n', from: 8, to: 14, size: 14 }],
    ['nothing before the start', { before: 0, lines: 1, bytes: 9 }, { text: '', from: 0, to: 0, size: 14 }],
  ] as const)
    test(name, () => assert.deepEqual(read(stream, ask), page));

  test('a character still being written is left for the next read, where the page holds anything else', () => {
    const torn = new TextEncoder().encode('ok €').subarray(0, 5);
    assert.deepEqual(read(torn, { lines: 1, bytes: 100 }), { text: 'ok ', from: 0, to: 3, size: 5 });
  });
});
