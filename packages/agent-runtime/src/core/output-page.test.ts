/** The bytes of a page of a stream (`output-page.ts`), which its contract leaves to a test: pages joined are the stream, byte for byte. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { outputPageIn, outputWindowOf, type OutputPage, type OutputPageAsk } from './output-page.ts';

/** What a read of `stream` asking `ask` answers, as a runner reads it: its window alone, its bytes before `first` gone. */
const read = (stream: Uint8Array, ask: OutputPageAsk, first = 0) => {
  const kept = { first, size: stream.length };
  const { at, length } = outputWindowOf(kept, ask);
  return outputPageIn(stream.subarray(at, at + length), at, kept, ask);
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
  ] as const)
    test(name, () => assert.deepEqual(read(stream, ask), page));

  test('a character still being written is left for the next read, where the page holds anything else', () => {
    const torn = new TextEncoder().encode('ok €').subarray(0, 5);
    assert.deepEqual(read(torn, { lines: 1, bytes: 100 }), { text: 'ok ', from: 0, to: 3, size: 5 });
  });
});

describe('a stream whose first bytes are gone', () => {
  const stream = new TextEncoder().encode('one\ntwo\nthree\n');
  for (const [name, ask, page] of [
    [
      'read on from a lost place: the first line kept',
      { from: 0, lines: 1, bytes: 9 },
      { text: 'two\n', from: 4, to: 8, size: 14, gone: true },
    ],
    [
      'read back to the first byte kept: its line is whole',
      { lines: 9, bytes: 10 },
      { text: 'two\nthree\n', from: 4, to: 14, size: 14, gone: true },
    ],
    ['read back before a lost place: no line', { before: 2, lines: 9, bytes: 9 }, { text: '', from: 4, to: 4, size: 14, gone: true }],
    ['a page after the first line kept loses nothing', { lines: 1, bytes: 99 }, { text: 'three\n', from: 8, to: 14, size: 14 }],
  ] satisfies [string, OutputPageAsk, OutputPage][])
    test(name, () => assert.deepEqual(read(stream, ask, 4), page));

  test('the pages read back from the end join into the bytes kept, and the last alone says the rest is gone', () => {
    for (const bytes of [6, 7, 10, 1000])
      for (const lines of [1, 2, 50]) {
        const pages: OutputPage[] = [];
        for (let before = stream.length; before > 4; before = pages.at(-1)?.from ?? 0)
          pages.push(read(stream, { before, lines, bytes }, 4));
        assert.deepEqual(
          pages.map((page) => page.gone),
          pages.map((_, i) => (i === pages.length - 1 ? true : undefined)),
        );
        const text = pages.reduceRight((read, page) => read + page.text, '');
        assert.equal(text, 'two\nthree\n', `${lines} lines of ${bytes} bytes`);
      }
  });

  test('a character cut at the first byte kept is passed over, read on or back', () => {
    const cut = new TextEncoder().encode('€uro\n');
    for (const ask of [{ from: 0 }, {}])
      assert.deepEqual(read(cut, { ...ask, lines: 1, bytes: 99 }, 1), { text: 'uro\n', from: 3, to: 7, size: 7, gone: true });
  });
});
