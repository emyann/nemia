import assert from 'node:assert';
import { describe, it } from 'vitest';
import { itemsOf, outlineOf, withAdded, withSegment, type Segment } from '../src/lib/outline.ts';

const RULES = [
  '# Rules',
  '',
  'Told to every agent.',
  '',
  '- **Ask first.** Nothing lands without a word.',
  '- **Small commits:** one idea each.',
  '',
  '## Routing',
  '',
  'Cards go by what they ask.',
  '',
  '- **intake**: an idea still loose.',
  '- **backlog**: too little to route.',
  '',
  'Where two routes fit, ask.',
  '',
].join('\n');

const NEMIA = ['# Nemia builds Nemia', 'An intro line.', '', '**One.** First.', '**Two.** Second.', '', 'Why: because.', ''].join('\n');

const joined = (words: string) => {
  const outline = outlineOf(words);
  const segments: Segment[] = outline.groups.flatMap((g) => [g.intro, ...g.items.map((i) => i.segment)]);
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  let at = 0;
  for (const s of sorted) {
    assert.strictEqual(s.start, at);
    at = s.end;
  }
  return at;
};

describe('outlineOf', () => {
  it('cuts a file into segments that together are exactly the file', () => {
    assert.strictEqual(joined(RULES), RULES.length);
    assert.strictEqual(joined(NEMIA), NEMIA.length);
    assert.strictEqual(joined(''), 0);
  });

  it('names groups and items by their headings and bold leads, numbered across the file', () => {
    const outline = outlineOf(RULES);
    assert.deepStrictEqual(
      outline.groups.map((g) => g.title),
      ['Rules', 'Routing'],
    );
    assert.deepStrictEqual(
      itemsOf(outline).map((i) => [i.number, i.title]),
      [
        [1, 'Ask first'],
        [2, 'Small commits'],
        [3, 'intake'],
        [4, 'backlog'],
      ],
    );
  });

  it('attaches a paragraph with no lead to the item before it', () => {
    const last = itemsOf(outlineOf(NEMIA)).at(-1);
    assert.ok(last);
    assert.match(NEMIA.slice(last.segment.start, last.segment.end), /Why: because/);
  });

  it('finds no item in a file with no bold lead', () => {
    assert.strictEqual(itemsOf(outlineOf('Just words.\n\nMore words.\n')).length, 0);
  });
});

describe('withSegment', () => {
  it('gives the words back where a segment is replaced by its own text', () => {
    for (const item of itemsOf(outlineOf(RULES))) {
      assert.strictEqual(withSegment(RULES, item.segment, RULES.slice(item.segment.start, item.segment.end)), RULES);
    }
  });

  it('changes only the range it replaces', () => {
    const [first] = itemsOf(outlineOf(RULES));
    assert.ok(first);
    const next = withSegment(RULES, first.segment, '- **Ask first.** Always.');
    assert.strictEqual(next, RULES.replace('- **Ask first.** Nothing lands without a word.', '- **Ask first.** Always.'));
  });
});

describe('withSegment, an item followed by a blank line', () => {
  it('keeps the blank line, with the box seeded as the reader seeds it', () => {
    const second = itemsOf(outlineOf(RULES))[1];
    assert.ok(second);
    const seeded = RULES.slice(second.segment.start, second.segment.end).trimEnd();
    assert.notStrictEqual(RULES.slice(second.segment.start, second.segment.end), seeded);
    const next = withSegment(RULES, second.segment, seeded.replace('one idea each', 'one idea each, plain'));
    assert.strictEqual(next, RULES.replace('one idea each', 'one idea each, plain'));
  });

  it('keeps two paragraph items apart', () => {
    const words = '**One.** A.\n\n**Two.** B.\n';
    const [one] = itemsOf(outlineOf(words));
    assert.ok(one);
    assert.strictEqual(withSegment(words, one.segment, '**One.** A!'), '**One.** A!\n\n**Two.** B.\n');
  });
});

describe('withAdded', () => {
  it("lands a new item after the first group's last item", () => {
    const next = withAdded(RULES, outlineOf(RULES), '- **New.** A rule.');
    assert.ok(next.indexOf('- **New.**') > next.indexOf('Small commits'));
    assert.ok(next.indexOf('- **New.**') < next.indexOf('## Routing'));
  });

  it('lands at the end of a file with no item', () => {
    const words = 'Just words.\n';
    assert.strictEqual(withAdded(words, outlineOf(words), '- **New.** A rule.'), 'Just words.\n- **New.** A rule.\n');
  });
});
