/**
 * A templated factory's tree merged three ways: a file compared whole first, `factory.json` by key, a markdown file's frontmatter by key
 * and its body by line, a clash of whole files at its path; the person's choices composed; versions ordered by number; and the plan. And
 * a template switch merged with no common base (`switchTrees`): each difference, and each file only the tree holds, a conflict.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compareVersions, compose, conflictCut, mergeTrees, planLines, switchTrees } from './index.ts';
import { diff3Lines, linesOf } from '../../line-diff/line-diff.ts';

/** A tree of text files, by path. */
const tree = (files: Record<string, string>) => Object.entries(files).map(([path, text]) => ({ path, bytes: Buffer.from(text) }));

/** The tree a merge composes, by path and text; refused where a conflict is left pending. */
function composed(...args: Parameters<typeof compose>) {
  const out = compose(...args);
  assert.ok('entries' in out, `composed: ${JSON.stringify(out)}`);
  return Object.fromEntries(out.entries.map((e) => [e.path, e.bytes.toString()]));
}

/** A step file: its frontmatter, then its body. */
const step = (head: string, body: string) => `---\nkind: step\nname: review\n${head}---\n${body}`;

describe("the factory's instruction, the one file a template's arrival leaves alone", () => {
  const mine = { 'NEMIA.md': 'Mine.\n' };
  const shipped = tree({ 'NEMIA.md': "The template's.\n", 'RULES.md': 'Rules.\n' });
  for (const [say, own] of [
    ['its own words stay', mine],
    ['none stays none', {}],
  ] as const) {
    test(`${say} where the last version shipped none, with no conflict, and the rules arrive`, () => {
      const merge = mergeTrees(tree({}), tree(own), shipped);
      assert.deepEqual(merge.conflicts, []);
      assert.deepEqual(composed(merge, {}), { ...own, 'RULES.md': 'Rules.\n' });
    });
  }
  test('a switch adds none where the tree holds none, and asks where it holds one', () => {
    const none = switchTrees(tree({}), shipped);
    assert.deepEqual(none.conflicts, []);
    assert.deepEqual(composed(none, {}), { 'RULES.md': 'Rules.\n' });
    assert.deepEqual([...new Set(switchTrees(tree(mine), shipped).conflicts.map((c) => c.at.split('#')[0]?.split(':')[0]))], ['NEMIA.md']);
  });
});

describe("a wait node's refused keys, in a workflow's step file: a conflict where only the tree's side holds one", () => {
  const SHIP = 'workflows/dev/ship.md';
  const file = (head: string, kind = 'step') => ({ [SHIP]: `---\nkind: ${kind}\n${head}---\n` });
  const base = tree(file('agent: closer\ngate: true\n'));
  const theirs = tree(file('waitsFor: [shipped]\n', 'wait'));
  test('the template makes the step a wait node: each key only the tree holds that a wait node refuses is a conflict, with its reason', () => {
    const ours = tree(file('agent: closer\ngate: true\ndisallowedTools: Bash(git push)\nbudget: 3\n'));
    const merge = mergeTrees(base, ours, theirs);
    assert.deepEqual(
      merge.conflicts.map((c) => [c.at, c.theirs, c.message !== undefined]),
      [
        [`${SHIP}#disallowedTools`, null, true],
        [`${SHIP}#budget`, null, true],
      ],
    );
    assert.deepEqual(
      composed(merge, { [`${SHIP}#disallowedTools`]: 'theirs', [`${SHIP}#budget`]: 'theirs' }),
      file('waitsFor: [shipped]\n', 'wait'),
    );
  });
  test('a key a wait node takes, one the template holds too, and a step the template leaves a step, merge cleanly', () => {
    const taken = mergeTrees(base, tree(file('agent: closer\ngate: true\nafter: review\n')), theirs);
    assert.deepEqual(taken.conflicts, []);
    const both = mergeTrees(
      base,
      tree(file('agent: closer\ngate: true\nbudget: 3\n')),
      tree(file('waitsFor: [shipped]\nbudget: 3\n', 'wait')),
    );
    assert.deepEqual(both.conflicts, []);
    const still = mergeTrees(
      base,
      tree(file('agent: closer\ngate: true\nbudget: 3\n')),
      tree(file('agent: closer\ngate: true\nrounds: 2\n')),
    );
    assert.deepEqual(still.conflicts, []);
  });
});

describe("a templated factory's tree merged three ways, row by row: by file, by key, by line, composed, ordered and planned", () => {
  test('a file one side changed is taken from it, the same change once, and a delete by the template where the tree kept base', () => {
    const base = tree({ 'a.md': 'a\n', 'b.md': 'b\n', 'c.md': 'c\n', 'd.md': 'd\n', 'e.md': 'e\n' });
    const ours = tree({ 'a.md': 'a\n', 'b.md': 'B\n', 'c.md': 'C\n', 'd.md': 'd\n', 'e.md': 'e\n' });
    const theirs = tree({ 'a.md': 'A\n', 'b.md': 'b\n', 'c.md': 'C\n', 'e.md': 'e\n', 'f.md': 'f\n' });
    const merge = mergeTrees(base, ours, theirs);
    assert.deepEqual(merge.merged, [
      { at: 'a.md', from: 'template' },
      { at: 'b.md', from: 'factory' },
      { at: 'c.md', from: 'both' },
      { at: 'd.md', from: 'template' },
      { at: 'f.md', from: 'template' },
    ]);
    assert.deepEqual(merge.conflicts, []);
    assert.deepEqual(composed(merge, {}), { 'a.md': 'A\n', 'b.md': 'B\n', 'c.md': 'C\n', 'e.md': 'e\n', 'f.md': 'f\n' });
  });
  test('a delete against a change, an add against another add, and two binaries changed apart conflict on the whole file', () => {
    const bin = (...bytes: number[]) => Buffer.from([0, ...bytes]);
    const base = [...tree({ 'gone.md': 'x\n' }), { path: 'p.bin', bytes: bin(1) }];
    const ours = [...tree({ 'new.md': 'mine\n' }), { path: 'p.bin', bytes: bin(2) }];
    const theirs = [...tree({ 'gone.md': 'y\n', 'new.md': 'theirs\n' }), { path: 'p.bin', bytes: bin(3) }];
    const merge = mergeTrees(base, ours, theirs);
    assert.deepEqual(merge.conflicts, [
      { at: 'gone.md', base: 'x\n', ours: null, theirs: 'y\n' },
      { at: 'new.md', base: null, ours: 'mine\n', theirs: 'theirs\n' },
      { at: 'p.bin', base: '(2 bytes, not text)', ours: '(2 bytes, not text)', theirs: '(2 bytes, not text)' },
    ]);
    const out = compose(merge, { 'gone.md': 'ours', 'new.md': { text: 'both\n' }, 'p.bin': 'theirs' });
    assert.ok('entries' in out);
    assert.deepEqual(
      out.entries.map((e) => [e.path, e.bytes]),
      [
        ['new.md', Buffer.from('both\n')],
        ['p.bin', bin(3)],
      ],
      'ours deleted it, so choosing ours deletes it; a binary chosen is its bytes, never its quote',
    );
  });
  test("a step's frontmatter merges by key: adjacent keys changed on each side are both kept, where a merge by line conflicts", () => {
    const base = step('budget: 5\nmodel: opus\n', 'Review it.\n');
    const ours = step('budget: 9\nmodel: opus\n', 'Review it.\n');
    const theirs = step('budget: 5\nmodel: sonnet\n', 'Review it.\n');
    assert.ok(
      diff3Lines(linesOf(base), linesOf(ours), linesOf(theirs)).some((segment) => 'conflict' in segment),
      'a merge by line alone conflicts on adjacent lines',
    );
    const merge = mergeTrees(tree({ 'w/review.md': base }), tree({ 'w/review.md': ours }), tree({ 'w/review.md': theirs }));
    assert.deepEqual(merge.conflicts, []);
    assert.deepEqual(composed(merge, {}), { 'w/review.md': step('budget: 9\nmodel: sonnet\n', 'Review it.\n') });
    const clash = mergeTrees(
      tree({ 'w/review.md': base }),
      tree({ 'w/review.md': ours }),
      tree({ 'w/review.md': step('budget: 7\nmodel: opus\n', 'Review it.\n') }),
    );
    assert.deepEqual(clash.conflicts, [{ at: 'w/review.md#budget', base: 'budget: 5\n', ours: 'budget: 9\n', theirs: 'budget: 7\n' }]);
    assert.deepEqual(composed(clash, { 'w/review.md#budget': { text: 'budget: 8' } }), {
      'w/review.md': step('budget: 8\nmodel: opus\n', 'Review it.\n'),
    });
  });
  test("a step's frontmatter merges by key where a key's value is on the lines under it: a `check: |-` block and a `tools:` list", () => {
    const check = (command: string) => `check: |-\n  npm test\n  ${command}\n`;
    const tools = (...names: string[]) => `tools:\n${names.map((name) => `  - ${name}\n`).join('')}`;
    const base = step(`${check('npm run lint')}${tools('Read', 'Grep')}`, 'Review it.\n');
    const ours = step(`${check('npm run typecheck')}${tools('Read', 'Grep')}`, 'Review it.\n');
    const theirs = step(`${check('npm run lint')}${tools('Read', 'Grep', 'Bash')}`, 'Review it.\n');
    const merge = mergeTrees(tree({ 'w/review.md': base }), tree({ 'w/review.md': ours }), tree({ 'w/review.md': theirs }));
    assert.deepEqual(merge.conflicts, []);
    assert.deepEqual(composed(merge, {}), {
      'w/review.md': step(`${check('npm run typecheck')}${tools('Read', 'Grep', 'Bash')}`, 'Review it.\n'),
    });
    const clash = mergeTrees(
      tree({ 'w/review.md': base }),
      tree({ 'w/review.md': ours }),
      tree({ 'w/review.md': step(`${check('npm run build')}${tools('Read', 'Grep')}`, 'Review it.\n') }),
    );
    assert.deepEqual(
      clash.conflicts.map((c) => [c.at, c.ours, c.theirs]),
      [['w/review.md#check', check('npm run typecheck'), check('npm run build')]],
      'the block conflicts as one key, its lines with it',
    );
  });
  test("a step's body merges by line, a conflict addressed by the file's base lines", () => {
    const base = step('', 'one\ntwo\nthree\n');
    const merge = mergeTrees(
      tree({ 's.md': base }),
      tree({ 's.md': step('', 'one\nmine\nthree\n') }),
      tree({ 's.md': step('', 'one\ntheirs\nthree\n') }),
    );
    assert.deepEqual(merge.conflicts, [{ at: 's.md:6-6', base: 'two\n', ours: 'mine\n', theirs: 'theirs\n' }]);
    assert.equal(linesOf(base)[5], 'two\n', 'line 6 of the base is the line in conflict');
    assert.deepEqual(composed(merge, { 's.md:6-6': 'theirs' }), { 's.md': step('', 'one\ntheirs\nthree\n') });
  });
  test('factory.json merges by key: hires by step and workflows as a set, both sides kept; a hire changed apart conflicts by its step', () => {
    const wiring = (workflows: string[], hires: Record<string, string>) => `${JSON.stringify({ workflows, hires }, null, 2)}\n`;
    const base = tree({ 'factory.json': wiring(['dev'], { 'dev/implement': 'implementer' }) });
    const ours = tree({ 'factory.json': wiring(['a', 'dev'], { 'dev/implement': 'implementer', 'dev/review': 'reviewer' }) });
    const theirs = tree({ 'factory.json': wiring(['b', 'dev'], { 'dev/implement': 'implementer', 'dev/land': 'shipper' }) });
    const merge = mergeTrees(base, ours, theirs);
    assert.deepEqual(merge.conflicts, []);
    assert.deepEqual(JSON.parse(composed(merge, {})['factory.json']), {
      workflows: ['a', 'b', 'dev'],
      hires: { 'dev/implement': 'implementer', 'dev/review': 'reviewer', 'dev/land': 'shipper' },
    });
    const clash = mergeTrees(
      base,
      tree({ 'factory.json': wiring(['dev'], { 'dev/implement': 'implementer', 'dev/review': 'reviewer' }) }),
      tree({ 'factory.json': wiring([], { 'dev/implement': 'implementer', 'dev/review': 'designer' }) }),
    );
    assert.deepEqual(clash.conflicts, [{ at: 'factory.json#hires.dev/review', base: null, ours: 'reviewer', theirs: 'designer' }]);
    assert.deepEqual(JSON.parse(composed(clash, { 'factory.json#hires.dev/review': 'theirs' })['factory.json']), {
      workflows: [],
      hires: { 'dev/implement': 'implementer', 'dev/review': 'designer' },
    });
  });
  test('an upgrade onto a template listing the builtin workflow: a factory rendered before gains it, and one that took it off keeps it off', () => {
    const wiring = (workflows: string[]) => `${JSON.stringify({ workflows, hires: {} }, null, 2)}\n`;
    const listed = (merge: ReturnType<typeof mergeTrees>) => JSON.parse(composed(merge, {})['factory.json']).workflows;
    const before = tree({ 'factory.json': wiring(['dev']) });
    const gained = mergeTrees(before, before, tree({ 'factory.json': wiring(['dev', 'stats-review']) }));
    assert.deepEqual(gained.conflicts, []);
    assert.deepEqual(listed(gained), ['dev', 'stats-review']);
    const listing = tree({ 'factory.json': wiring(['dev', 'stats-review']) });
    const keptOff = mergeTrees(listing, tree({ 'factory.json': wiring(['dev']) }), listing);
    assert.deepEqual(keptOff.conflicts, []);
    assert.deepEqual(listed(keptOff), ['dev']);
  });
  test('compose waits on every conflict, names those pending, and ignores a choice for an address that is no conflict', () => {
    const merge = mergeTrees(
      tree({ 'a.md': 'a\n', 'b.md': 'b\n' }),
      tree({ 'a.md': 'x\n', 'b.md': 'y\n' }),
      tree({ 'a.md': 'A\n', 'b.md': 'B\n' }),
    );
    assert.deepEqual(
      merge.conflicts.map((c) => c.at),
      ['a.md:1-1', 'b.md:1-1'],
    );
    const pending = compose(merge, { 'a.md:1-1': 'ours', 'c.md': 'theirs' });
    assert.ok('pending' in pending);
    assert.deepEqual(
      pending.pending.map((c) => c.at),
      ['b.md:1-1'],
    );
    assert.deepEqual(composed(merge, { 'a.md:1-1': 'ours', 'b.md:1-1': 'theirs', 'c.md': 'theirs' }), { 'a.md': 'x\n', 'b.md': 'B\n' });
  });
  test('versions are ordered by number, so 1.10.0 is above 1.9.0', () => {
    assert.ok(compareVersions('1.10.0', '1.9.0') > 0);
    assert.ok(compareVersions('0.9.0', '1.0.0') < 0);
    assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  });
  test('the plan says what merges and each conflict with its sides, then the upgrade to file and after it the line that resolves each; a status keeps a side cut', () => {
    const merge = mergeTrees(
      tree({ 'a.md': 'a\n', 'b.md': 'b\n' }),
      tree({ 'a.md': 'x\n', 'b.md': 'b\n' }),
      tree({ 'a.md': 'A\n', 'b.md': 'B\n' }),
    );
    const next = { line: 'nemia factory upgrade made --to 1.1.0 --set a=1 --plan sha256:d', digest: 'sha256:d', dropped: ['b', 'c'] };
    assert.deepEqual(planLines('made', '1.0.0', '1.1.0', merge, next), [
      'made: 1.0.0 → 1.1.0',
      'merges cleanly: 1',
      '  b.md  from the template',
      'conflicts: 1',
      '  a.md:1-1',
      '    base:',
      '      | a',
      '    ours:',
      '      | x',
      '    theirs:',
      '      | A',
      'dropped: b, c',
      'plan: sha256:d',
      'first, nemia factory upgrade made --to 1.1.0 --set a=1 --plan sha256:d files it; then a choice for each conflict:',
      "    nemia factory resolve made 'a.md:1-1' --ours|--theirs|--file <path>",
      'the daemon merges once each conflict is resolved.',
    ]);
    assert.ok(
      !planLines('made', '1.0.0', '1.1.0', merge, { ...next, dropped: [] }).some((l) => l.startsWith('dropped:')),
      'no line where none is dropped',
    );
    const long = { at: 'a.md', base: 'x\n'.repeat(5), ours: null, theirs: 'y\n' };
    assert.deepEqual(conflictCut(long, 2), { at: 'a.md', base: 'x\nx\n… 3 more lines: read applied/a.md\n', ours: null, theirs: 'y\n' });
  });
});

/** A frontmatter key's text on one side of a real upgrade, sdlc 22.0.0 to 22.2.2, by the conflict it was. */
const sideOf = (conflict: string, side: string) =>
  fs.readFileSync(path.join(import.meta.dirname, '../../../test/fixtures/upgrade-quotes', `${conflict}.${side}.txt`), 'utf8');

/** The merge of one step file whose sides differ in `head`, and in their body where one is given. */
const headsMerged = (base: string, ours: string, theirs: string, bodies = ['', '', '']) =>
  mergeTrees(
    tree({ 's.md': step(base, bodies[0] ?? '') }),
    tree({ 's.md': step(ours, bodies[1] ?? '') }),
    tree({ 's.md': step(theirs, bodies[2] ?? '') }),
  );

describe('a frontmatter key in other quotes is no change: the other side is taken as written, and anything more still asks', () => {
  test.for(['settings-build', 'settings-quick', 'gate'])(
    "%s, a real conflict whose tree's side had only lost its quotes, takes the template's text with no question",
    (conflict) => {
      const [base, ours, theirs] = ['base', 'ours', 'theirs'].map((side) => sideOf(conflict, side)) as [string, string, string];
      assert.notEqual(ours, base);
      const merge = headsMerged(base, ours, theirs);
      assert.deepEqual(merge.conflicts, []);
      assert.deepEqual(composed(merge, {}), { 's.md': step(theirs, '') });
    },
  );
  test.for([
    ['the template only took the quotes off: the tree keeps its own text', 'd: "x"\n', 'd: y # mine\n', 'd: x\n', 'd: y # mine\n'],
    ['the template only took the quotes off a key the tree removed: it stays removed', 'd: "x"\n', '', 'd: x\n', ''],
    ['both made the same change in other quotes: the tree keeps its own text', 'd: x\n', 'd: "y"\n', 'd: y\n', 'd: "y"\n'],
    ['a comment all three sides hold is no change', 'd: "x" # why\n', 'd: x   # why\n', 'd: z # why\n', 'd: z # why\n'],
    ['a map whose keys the tree holds in another order is no change', 'd:\n  a: x\n  b: y\n', 'd:\n  b: y\n  a: x\n', 'd: z\n', 'd: z\n'],
    ['a # inside a block of text is no comment', 'd: "# a\\nb"\n', 'd: |-\n  # a\n  b\n', 'd: z\n', 'd: z\n'],
  ] as const)('%s', ([, base, ours, theirs, merged]) => {
    const merge = headsMerged(base, ours, theirs);
    assert.deepEqual(merge.conflicts, []);
    assert.deepEqual(composed(merge, {}), { 's.md': step(merged, '') });
  });
  test.for([
    ['a comment the tree added', 'd:\n  a: "x"\n', 'd:\n  # mine\n  a: x\n', 'd:\n  a: "z"\n'],
    ['a comment the tree moved', 'd:\n  a: x # why\n  b: y\n', 'd:\n  a: x\n  b: y # why\n', 'd:\n  a: z # why\n  b: y\n'],
    ['true against "true"', 'd: true\n', 'd: "true"\n', 'd: false\n'],
    ['1.10 against 1.1', 'd: 1.10\n', 'd: 1.1\n', 'd: 2\n'],
    ['0o17 against 15', 'd: 0o17\n', 'd: 15\n', 'd: 0o20\n'],
    ['a key the tree removed', 'd: "x"\n', null, 'd: z\n'],
    ['a key the template removed', 'd: "x"\n', 'd: z\n', null],
    ['a side that does not parse, in other spaces', 'd: [x\n', 'd:  [x\n', 'd: z\n'],
  ] as const)('%s still asks where both sides changed the key, each side quoted as its file writes it', ([, base, ours, theirs]) => {
    assert.deepEqual(headsMerged(base, ours ?? '', theirs ?? '').conflicts, [{ at: 's.md#d', base, ours, theirs }]);
  });
  test.for([
    ['the tree added after a line the template extended', 'a\n', 'a\nmine\n', 'a more\nand more\n', 'theirs'],
    ['the tree replaced lines the template added before', 'a\nb\n', 'mine\n', 'more\na\nb\n', 'ours'],
    ['the tree added after a line the template reworded', 'a\n', 'a\nmine\n', 'A\n', 'theirs'],
    ['the tree added around a line the template reworded', 'a\n', 'mine\na\nmine too\n', 'A\n', 'theirs'],
  ] as const)("%s: the body's conflict is asked as before, beside a key that no longer is", ([, base, ours, theirs, reworded]) => {
    const merge = headsMerged('d: "x"\n', 'd: x\n', 'd: z\n', [base, ours, theirs]);
    assert.deepEqual(merge.conflicts, [{ at: `s.md:6-${5 + linesOf(base).length}`, base, ours, theirs, both: { reworded } }]);
  });
});

describe('a template switch merged with no common base, row by row: nothing the tree holds is replaced or dropped without a choice', () => {
  test('a file both hold alike is clean and not listed; one only the template holds is added; the merge says it had no base', () => {
    const merge = switchTrees(tree({ 'same.md': 's\n' }), tree({ 'same.md': 's\n', 'new.md': 'n\n' }));
    assert.equal(merge.base, 'none');
    assert.equal(mergeTrees([], [], []).base, 'common', 'a three-way merge says it had one');
    assert.deepEqual(merge.merged, [{ at: 'new.md', from: 'template' }]);
    assert.deepEqual(merge.conflicts, []);
    assert.deepEqual(composed(merge, {}), { 'new.md': 'n\n', 'same.md': 's\n' });
  });
  test('a text both hold differently conflicts with both sides and no base, each differing run of lines, one-sided ones too', () => {
    const merge = switchTrees(tree({ 'RULES.md': 'Never push.\nNever deploy.\n' }), tree({ 'RULES.md': 'Never push.\nWrite tests.\n' }));
    assert.deepEqual(merge.conflicts, [{ at: 'RULES.md:2-2', base: null, ours: 'Never deploy.\n', theirs: 'Write tests.\n' }]);
    const added = switchTrees(tree({ 'RULES.md': 'Never push.\n' }), tree({ 'RULES.md': 'Never push.\nWrite tests.\n' }));
    assert.deepEqual(
      added.conflicts,
      [{ at: 'RULES.md:2-1', base: null, ours: '', theirs: 'Write tests.\n' }],
      'a line only the template adds asks',
    );
    assert.deepEqual(composed(merge, { 'RULES.md:2-2': 'ours' }), { 'RULES.md': 'Never push.\nNever deploy.\n' });
  });
  test('a file only the tree holds is a conflict whose template side is none: --ours keeps it, --theirs drops it', () => {
    const merge = switchTrees(tree({ 'agents/alma.md': 'Alma.\n' }), []);
    assert.deepEqual(merge.conflicts, [{ at: 'agents/alma.md', base: null, ours: 'Alma.\n', theirs: null }]);
    assert.deepEqual(composed(merge, { 'agents/alma.md': 'ours' }), { 'agents/alma.md': 'Alma.\n' });
    assert.deepEqual(composed(merge, { 'agents/alma.md': 'theirs' }), {});
  });
  test('factory.json by key: a hire set apart and a hire only the tree sets conflict by step, one only the template sets is added', () => {
    const wiring = (workflows: string[], hires: Record<string, string>) => `${JSON.stringify({ workflows, hires }, null, 2)}\n`;
    const ours = tree({ 'factory.json': wiring(['build'], { 'build/implement': 'alma', 'build/lint': 'lin' }) });
    const theirs = tree({ 'factory.json': wiring(['build', 'quick'], { 'build/implement': 'bruno', 'build/land': 'cleo' }) });
    const merge = switchTrees(ours, theirs);
    assert.deepEqual(merge.conflicts, [
      { at: 'factory.json#hires.build/implement', base: null, ours: 'alma', theirs: 'bruno' },
      { at: 'factory.json#hires.build/lint', base: null, ours: 'lin', theirs: null },
    ]);
    assert.deepEqual(
      JSON.parse(
        composed(merge, { 'factory.json#hires.build/implement': 'ours', 'factory.json#hires.build/lint': 'theirs' })['factory.json'],
      ),
      { workflows: ['build', 'quick'], hires: { 'build/implement': 'alma', 'build/land': 'cleo' } },
      "the template's workflows taken, as they hold the tree's; its new hire added",
    );
  });
  test('factory.json: workflows the template does not hold all of are one conflict, both lists shown', () => {
    const wiring = (workflows: string[]) => `${JSON.stringify({ workflows, hires: {} }, null, 2)}\n`;
    const merge = switchTrees(tree({ 'factory.json': wiring(['build', 'mine']) }), tree({ 'factory.json': wiring(['build', 'quick']) }));
    assert.deepEqual(
      merge.conflicts.map((c) => [c.at, c.base, JSON.parse(c.ours ?? 'null'), JSON.parse(c.theirs ?? 'null')]),
      [['factory.json#workflows', null, ['build', 'mine'], ['build', 'quick']]],
    );
  });
  test("a step's frontmatter by key, with no base, and its body by line after it", () => {
    const ours = step('model: opus\nbudget: 5\n', 'Run npm run md3.\nCheck it.\n');
    const theirs = step('model: sonnet\nrounds: 3\n', 'Check it.\n');
    const merge = switchTrees(tree({ 'w/implement.md': ours }), tree({ 'w/implement.md': theirs }));
    assert.deepEqual(merge.conflicts, [
      { at: 'w/implement.md#model', base: null, ours: 'model: opus\n', theirs: 'model: sonnet\n' },
      { at: 'w/implement.md#budget', base: null, ours: 'budget: 5\n', theirs: null },
      { at: 'w/implement.md:7-7', base: null, ours: 'Run npm run md3.\n', theirs: '' },
    ]);
    assert.equal(linesOf(ours)[6], 'Run npm run md3.\n', "line 7 of the tree's file is the line in conflict");
    assert.deepEqual(
      composed(merge, { 'w/implement.md#model': 'theirs', 'w/implement.md#budget': 'ours', 'w/implement.md:7-7': 'ours' }),
      { 'w/implement.md': step('model: sonnet\nrounds: 3\nbudget: 5\n', 'Run npm run md3.\nCheck it.\n') },
      "the template's new key added after the key it follows in the template",
    );
  });
  test('a binary both hold differently conflicts whole', () => {
    const merge = switchTrees([{ path: 'p.bin', bytes: Buffer.from([0, 1]) }], [{ path: 'p.bin', bytes: Buffer.from([0, 2]) }]);
    assert.deepEqual(merge.conflicts, [{ at: 'p.bin', base: null, ours: '(2 bytes, not text)', theirs: '(2 bytes, not text)' }]);
  });
  test('the plan of a switch names both templates, says there is no common base, and quotes no base side', () => {
    const merge = switchTrees(tree({ 'a.md': 'x\n' }), tree({ 'a.md': 'A\n' }));
    const next = { line: 'nemia factory upgrade made --to 2.0.0 --template later --plan sha256:d', digest: 'sha256:d', dropped: [] };
    const lines = planLines('made', '0.1.7', '2.0.0', merge, next, { from: 'mine', to: 'later' });
    assert.equal(lines[0], 'made: mine 0.1.7 → later 2.0.0');
    assert.match(lines[1] ?? '', /^switch: .*no common base/);
    assert.ok(!lines.some((l) => l.trim().startsWith('base:')), lines.join('\n'));
    assert.ok(lines.includes('    theirs:') && lines.includes('    ours:'), lines.join('\n'));
  });
});
