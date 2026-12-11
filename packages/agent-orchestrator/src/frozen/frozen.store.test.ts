/**
 * Content kept once in the store (`FrozenDoor`): its bytes under `frozen/<hex>/` and its record, kept again where it is held; and
 * every folder and file of it without a write bit, and still removed by the sweep; a run's factory's home (`runHomeAt`): the one
 * kept in the
 * store, else the run's own copy of before, none for a run that froze none, a link refused before anything is kept; and what a filing finds
 * of it (`startFoundAt`): its `.mcp.json` and the skills of the home and of each folder a session in it may be added.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { Effect } from 'effect';
import { FrozenDoor, homeFilesOf, homeSkillApplies, runHomeAt, startFoundAt } from './frozen.store.ts';
import { formerHomeOf } from './former.store.ts';
import { workflowFilesOf, type WorkflowFile } from './files.store.ts';
import { frozenDir } from '../record/places.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { FROZEN_KEPT_FOR, frozenKey } from './frozen-keys.ts';
import { dependencySkillsOf } from '../skills/read.store.ts';
import { dependencyFilesOf } from '../agents/agents.store.ts';
import { Invalid } from '../refusal/refusal.ts';

/** A factory's tree holding `home/`, with the files given, by their paths from it. */
const treeWith = (files: Record<string, string>) => {
  const tree = scratch('wf-home-tree-');
  for (const [at, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(tree, 'home', at)), { recursive: true });
    fs.writeFileSync(path.join(tree, 'home', at), text);
  }
  return tree;
};

/** The files kept through the Frozen door of the store `store`; the hex. */
const kept = (store: string, files: readonly WorkflowFile[]) =>
  Effect.runPromise(Effect.flatMap(FrozenDoor, (door) => door.frozen.keep(files)).pipe(Effect.provide(StoreRoot.layer(store))));

describe('FrozenDoor: content kept once under the digest of its files, its record made after its bytes', () => {
  test('the same files kept twice are one folder, read-only and not written again, and one record', async () => {
    const store = scratch('wf-frozen-door-');
    const files = [{ path: 'a/b.txt', mode: 0o644, bytes: Buffer.from('b') }];
    const hex = await kept(store, files);
    const at = path.join(frozenDir(store, hex), 'a', 'b.txt');
    assert.equal(fs.readFileSync(at, 'utf8'), 'b');
    assert.equal(fs.statSync(at).mode & 0o222, 0, 'no write bit');
    const was = fs.statSync(frozenDir(store, hex)).mtimeMs;
    assert.equal(await kept(store, files), hex);
    assert.equal(fs.statSync(frozenDir(store, hex)).mtimeMs, was, 'a content held is not written again');
    assert.deepEqual(
      workflowFilesOf(frozenDir(store, hex)).map((f) => f.path),
      ['a/b.txt'],
    );
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(store)));
    const record = await Effect.runPromise(keyspace.docGet(frozenKey(hex)));
    assert.ok(record !== undefined, 'its record is there');
    assert.deepEqual(fs.readdirSync(frozenDir(store)), [hex], 'no sibling folder is left');
  });
});

describe('a kept folder is read-only throughout, and the sweep still removes it', () => {
  test('no directory and no file of it has a write bit, and pruned removes it once past its grace', async () => {
    const store = scratch('wf-frozen-readonly-');
    const hex = await kept(store, [
      { path: 'a/b/c.txt', mode: 0o644, bytes: Buffer.from('c') },
      { path: 'top.txt', mode: 0o755, bytes: Buffer.from('t') },
    ]);
    const start = Date.now();
    const root = frozenDir(store, hex);
    const everything = [root, ...(fs.readdirSync(root, { recursive: true }) as string[]).map((p) => path.join(root, p))];
    assert.deepEqual(
      everything.filter((p) => (fs.statSync(p).mode & 0o222) !== 0),
      [],
      'each directory and file is without a write bit',
    );
    const gone = await Effect.runPromise(
      Effect.flatMap(FrozenDoor, (door) => door.frozen.pruned(start + FROZEN_KEPT_FOR + 1000)).pipe(Effect.provide(StoreRoot.layer(store))),
    );
    assert.deepEqual(gone, [hex]);
    assert.deepEqual(fs.readdirSync(frozenDir(store)), [], 'the folder and what it held are removed');
  });
});

describe("a run's factory's home (runHomeAt), and what a filing finds of it", () => {
  test("the tree's home is kept whole in the store, read-only, and found again for the run's filings", async () => {
    const store = scratch('wf-home-store-');
    const tree = treeWith({ 'CLAUDE.md': '# home\n', '.claude/skills/steer/SKILL.md': '---\nkind: step\nname: steer\n---\n', '.mcp.json': '{}' });
    const run = { id: 'r-1' };
    const hex = await kept(store, homeFilesOf(tree) ?? assert.fail('the tree holds a home'));
    const copy = runHomeAt(store, { ...run, frozenHome: hex });
    assert.equal(copy, frozenDir(store, hex));
    assert.ok(copy !== undefined);
    assert.equal(fs.readFileSync(path.join(copy, 'CLAUDE.md'), 'utf8'), '# home\n');
    assert.equal(fs.statSync(path.join(copy, 'CLAUDE.md')).mode & 0o222, 0, 'no write bit');
    const workspace = scratch('wf-home-ws-');
    fs.mkdirSync(path.join(workspace, '.claude', 'skills', 'repo'), { recursive: true });
    fs.writeFileSync(path.join(workspace, '.claude', 'skills', 'repo', 'SKILL.md'), '---\nkind: step\nname: repo\n---\n');
    fs.mkdirSync(path.join(workspace, '.claude', 'skills', 'nothing'), { recursive: true });
    const found = startFoundAt(store, { ...run, frozenHome: hex }, workspace).start;
    assert.deepEqual(found, { home: copy, mcp: true, skills: { [copy]: ['steer'], [workspace]: ['repo'] } });
  });
  test('a run started before the store kept homes is found at its own copy, and a record naming the store wins', async () => {
    const store = scratch('wf-home-store-');
    const own = formerHomeOf(store, 'r-7', 'abc');
    fs.mkdirSync(path.join(own, '.claude', 'skills', 'old'), { recursive: true });
    fs.writeFileSync(path.join(own, '.claude', 'skills', 'old', 'SKILL.md'), '---\nkind: step\nname: old\n---\n');
    assert.equal(runHomeAt(store, { id: 'r-7', homeFiles: 'abc' }), own);
    assert.deepEqual(startFoundAt(store, { id: 'r-7', homeFiles: 'abc' }, '/wt').start.skills[own], ['old']);
    const tree = treeWith({ 'CLAUDE.md': '# home\n' });
    const hex = await kept(store, homeFilesOf(tree) ?? assert.fail('the tree holds a home'));
    assert.equal(runHomeAt(store, { id: 'r-7', homeFiles: 'abc', frozenHome: hex }), frozenDir(store, hex));
  });
  test('a factory made by hand, or whose tree holds no home, keeps none, and a run that froze none finds none', () => {
    const store = scratch('wf-home-store-');
    assert.equal(homeFilesOf(undefined), undefined);
    assert.equal(homeFilesOf(scratch('wf-home-bare-')), undefined);
    assert.equal(runHomeAt(store, { id: 'r-2' }), undefined);
    assert.deepEqual(
      startFoundAt(store, { id: 'r-2' }, '/wt').start,
      { mcp: false, skills: { '/wt': [] } },
      'no home: the workspace still answers',
    );
  });
  test("a run's dependency skills are kept as a plugin once, a refused one left out, and found again by every run's filing", async () => {
    const store = scratch('wf-dep-store-');
    const volume = scratch('wf-dep-volume-');
    for (const skill of ['one', 'two']) {
      fs.mkdirSync(path.join(volume, 'deps', 'p', 'skills', skill), { recursive: true });
      fs.writeFileSync(
        path.join(volume, 'deps', 'p', 'skills', skill, 'SKILL.md'),
        '---\nkind: step\nname: ' + skill + '\n' + (skill === 'one' ? 'allowed-tools: Bash(curl *)\n' : '') + '---\nkind: step\n',
      );
    }
    fs.mkdirSync(path.join(volume, 'deps', 'q', 'skills', 'two'), { recursive: true });
    fs.writeFileSync(path.join(volume, 'deps', 'q', 'skills', 'two', 'SKILL.md'), '---\nkind: step\nname: two\n---\n');
    const files = dependencyFilesOf(dependencySkillsOf(volume, 'v', ['deps/*/skills/*'])) ?? assert.fail('a skill is found');
    assert.deepEqual(
      files.map((f) => f.path),
      ['.claude-plugin/plugin.json', 'skills/one/SKILL.md'],
      'two is held by two dependencies, so refused and left out',
    );
    const dependencyFiles = await kept(store, files);
    const plugin = frozenDir(store, dependencyFiles);
    assert.equal(JSON.parse(fs.readFileSync(path.join(plugin, '.claude-plugin', 'plugin.json'), 'utf8')).name, 'nemia-dependencies');
    assert.equal(
      fs.readFileSync(path.join(plugin, 'skills', 'one', 'SKILL.md'), 'utf8'),
      '---\nkind: step\nname: one\n---\n',
      'its allowed-tools is not copied',
    );
    assert.match(
      fs.readFileSync(path.join(volume, 'deps', 'p', 'skills', 'one', 'SKILL.md'), 'utf8'),
      /allowed-tools/,
      'the source is untouched',
    );
    assert.deepEqual(startFoundAt(store, { id: 'r-5', dependencyFiles }, '/wt').start.dependencies, { plugin, names: ['one'] });
    assert.equal(dependencyFilesOf(new Map()), undefined, 'none found, no plugin');
    assert.equal(startFoundAt(store, { id: 'r-6' }, '/wt').start.dependencies, undefined);
  });
  test("a home skill's applies: is read off the run's frozen home, a skill declaring none left out, and a run with no home has none", async () => {
    const store = scratch('wf-home-store-');
    const tree = treeWith({
      '.claude/skills/a/SKILL.md': '---\nkind: step\nname: a\napplies: ["apps/web/**"]\n---\n',
      '.claude/skills/b/SKILL.md': '---\nkind: step\nname: b\n---\n',
    });
    const run = { id: 'r-3' };
    const frozenHome = await kept(store, homeFilesOf(tree) ?? assert.fail('the tree holds a home'));
    assert.deepEqual(homeSkillApplies(store, { ...run, frozenHome }), [{ skill: 'a', globs: ['apps/web/**'] }]);
    assert.deepEqual(homeSkillApplies(store, { id: 'r-4' }), []);
  });
  test('a link in the home is refused before anything is copied', () => {
    const tree = treeWith({ 'CLAUDE.md': '# home\n' });
    fs.symlinkSync('/etc/hostname', path.join(tree, 'home', 'linked'));
    assert.throws(() => homeFilesOf(tree), Invalid);
  });
});
