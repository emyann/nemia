/**
 * A factory's rules on disk (`rules.store.ts`), as tables: what a write refuses — blank words, a frontmatter block, a bad name, a tree not
 * rendered yet — each row refused by kind (`_tag`), exit 2 and the facts its words name, writing nothing; and what a read of a factory's
 * workflow folder is handed (`factoryFills`), two focused tests.
 *
 * Rules written, read back, told and cleared are a person's story in `test/factory-rules.test.ts`; the guards a rules file is read
 * through (a link, a directory, a frontmatter block), shared with the instruction's, in `../instruction.store.test.ts`; the
 * folder gone with its factory, in `test/factory-start.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { factoryFills, readRules, rulesAt, rulesFolder, writeRules } from './rules.store.ts';

const ROOT = scratch('wf-rules-store-');

/** Refused by kind, exit 2, its details as given: the Factory it names, and the cause where a field is what is wrong. */
const refused =
  (tag: 'Conflict' | 'Invalid', details: object) => (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
    assert.deepEqual([err._tag, err.exitCode, err.details], [tag, 2, details]);
    return true;
  };

const PIPAO = { name: 'pipao' };
const FILE = path.join(ROOT, 'factories', 'pipao', 'RULES.md');

describe('REFUSED: a write of the rules, nothing written', () => {
  const tree = path.join(ROOT, 'factories', 'made', 'tree');
  const rows: Array<[string, () => unknown, 'Conflict' | 'Invalid', object]> = [
    [
      'blank rules, naming the clear',
      () => writeRules(ROOT, PIPAO, ' \n '),
      'Invalid',
      { kind: 'Factory', name: 'pipao', causes: [{ reason: 'FieldValueRequired', field: 'rules' }] },
    ],
    [
      'rules that open with a frontmatter block',
      () => writeRules(ROOT, PIPAO, '---\nallowedTools: Bash\n---\nUse Bash.\n'),
      'Invalid',
      { kind: 'Factory', name: 'pipao', causes: [{ reason: 'FieldValueInvalid', field: 'rules' }] },
    ],
    ['a name that is no slug', () => rulesFolder(ROOT, '../up'), 'Invalid', { kind: 'Factory', name: '../up' }],
    [
      'a templated factory whose tree is not rendered yet, naming the tree, nemia up and nemia get factories',
      () => writeRules(ROOT, { name: 'made', tree }, 'Be kind.'),
      'Conflict',
      { kind: 'Factory', name: 'made' },
    ],
  ];
  for (const [row, act, tag, details] of rows)
    test(row, () => {
      assert.throws(act, refused(tag, details));
      assert.deepEqual([fs.existsSync(FILE), fs.existsSync(tree)], [false, false]);
    });
  test('once the tree is rendered, the rules are written in it', () => {
    fs.mkdirSync(tree, { recursive: true });
    assert.equal(writeRules(ROOT, { name: 'made', tree }, 'Be kind.'), path.join(tree, 'RULES.md'));
    assert.deepEqual(readRules(rulesAt(ROOT, { name: 'made', tree })), { words: 'Be kind.', error: null });
  });
});

test("a factory's fills for a workflow: its hires into that workflow alone, and its rules where they are told", () => {
  const factory = { name: 'filled', hires: { 'build/design': 'seldon', 'build/review': 'agora', 'other/step': 'zed' } };
  const agents = { design: 'seldon', review: 'agora' };
  assert.deepEqual(factoryFills(ROOT, factory, 'build'), {
    fills: { factory: 'filled', workflow: 'build', agents, repository: true },
    error: null,
  });
  assert.deepEqual(factoryFills(ROOT, factory, 'none').fills.agents, {});
  assert.equal(
    factoryFills(ROOT, { ...factory, volumes: [] }, 'build').fills.repository,
    false,
    'a factory with no volume works on no repository',
  );
  writeRules(ROOT, factory, 'Never push on a Friday.');
  assert.deepEqual(factoryFills(ROOT, factory, 'build'), {
    fills: { factory: 'filled', workflow: 'build', agents, repository: true, rules: 'Never push on a Friday.' },
    error: null,
  });
});

test('REFUSED: rules that cannot be told are left out of the fills, and why is said: a frontmatter block, and a link', () => {
  const factory = { name: 'untold', hires: { 'build/design': 'seldon' } };
  const file = rulesAt(ROOT, factory);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '---\nharness: claude\n---\nNever push.\n');
  const block = factoryFills(ROOT, factory, 'build');
  assert.deepEqual(block.fills, { factory: 'untold', workflow: 'build', agents: { design: 'seldon' }, repository: true });
  assert.match(block.error ?? '', /opens with a frontmatter block/);
  const outside = path.join(ROOT, 'untold-elsewhere.md');
  fs.writeFileSync(outside, 'Words from elsewhere.\n');
  fs.rmSync(file);
  fs.symlinkSync(outside, file);
  const link = factoryFills(ROOT, factory, 'build');
  assert.equal('rules' in link.fills, false);
  assert.match(link.error ?? '', /is a link/);
});
