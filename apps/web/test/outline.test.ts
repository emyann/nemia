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

const SECTIONED = [
  '- **Ask first.** Nothing lands without a word.',
  '',
  '## The code',
  '',
  'Each path below is from the root of the workspace, and its facts are the CLAUDE.md of each folder you change, which you read first.',
  '',
  '- **Errors say what to do next.** A message names the fix.',
  '',
  '## Effect',
  '',
  'Before you read a file that imports `effect`, read its docs.',
  '',
  '## Git',
  '',
  '- Commit on your branch: small commits, plain messages.',
  '- **A step never pushes.** The run does it.',
  '- If you are a step, commit as you go.',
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
    assert.strictEqual(joined(SECTIONED), SECTIONED.length);
    assert.strictEqual(joined(''), 0);
  });

  it("names groups and items by their headings, bold leads and each group's own text, numbered across the file", () => {
    const outline = outlineOf(RULES);
    assert.deepStrictEqual(
      outline.groups.map((g) => g.title),
      ['Rules', 'Routing'],
    );
    assert.deepStrictEqual(
      itemsOf(outline).map((i) => [i.number, i.title]),
      [
        [1, 'Told to every agent'],
        [2, 'Ask first'],
        [3, 'Small commits'],
        [4, 'Cards go by what they ask'],
        [5, 'intake'],
        [6, 'backlog'],
      ],
    );
  });

  it("gives every section of the file its entries, a section's paragraph and its plain bullets before a lead its own", () => {
    const outline = outlineOf(SECTIONED);
    assert.deepStrictEqual(
      outline.groups.map((g) => [g.title, g.items.map((i) => i.title)]),
      [
        [null, ['Ask first']],
        ['The code', ['Each path below is from the root of the workspace, and its facts are the…', 'Errors say what to do next']],
        ['Effect', ['Before you read a file that imports effect, read its docs']],
        ['Git', ['Commit on your branch', 'A step never pushes']],
      ],
    );
    const effect = outline.groups[2]?.items[0];
    assert.ok(effect);
    assert.strictEqual(
      SECTIONED.slice(effect.segment.start, effect.segment.end).trim(),
      'Before you read a file that imports `effect`, read its docs.',
    );
    assert.deepStrictEqual(
      itemsOf(outline).map((i) => i.number),
      [1, 2, 3, 4, 5, 6],
    );
  });

  it("titles a section's own text with its paired marks taken off, an identifier's underscores and a lone mark kept", () => {
    const words = [
      '- **Ask first.** A rule.',
      '',
      '## Setup',
      '',
      'Set `WF_ROOT` and node_modules, **twice**, _now_ or 2 * 3 times.',
      '',
    ].join('\n');
    assert.strictEqual(outlineOf(words).groups[1]?.items[0]?.title, 'Set WF_ROOT and node_modules, twice, now or 2 * 3 times');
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
    const first = itemsOf(outlineOf(RULES)).find((i) => i.title === 'Ask first');
    assert.ok(first);
    const next = withSegment(RULES, first.segment, '- **Ask first.** Always.');
    assert.strictEqual(next, RULES.replace('- **Ask first.** Nothing lands without a word.', '- **Ask first.** Always.'));
  });
});

describe('withSegment, an item followed by a blank line', () => {
  it('keeps the blank line, with the box seeded as the reader seeds it', () => {
    const second = itemsOf(outlineOf(RULES)).find((i) => i.title === 'Small commits');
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
