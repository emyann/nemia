/**
 * `nemia skills add` and `nemia skills update` typed against a served store, the source a scratch git repository: the skill is installed
 * and pinned; `skills update` with no name lists what each installed skill would change and writes neither the library nor the pin; with
 * the name it moves the pin and names the file it changed.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-skills-', () => {});
afterAll(store.stop);

const repo = scratch('nemia-skills-upstream-');
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' }).trim();
const SKILL = path.join(repo, 'skills', 'tidy', 'SKILL.md');
git('init', '-q', '-b', 'main');
write(SKILL, '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it.\n');
git('add', '-A');
git('commit', '-q', '-m', 'first');
const first = git('rev-parse', 'HEAD');

const LIBRARY_SKILL = path.join(store.root, 'workflows', 'skills', 'tidy', 'SKILL.md');
const LOCK = path.join(store.root, 'workflows', 'skills-lock.json');
const lock = () => fs.readFileSync(LOCK, 'utf8');

test('a dry run prints the commit an install would pin and writes no folder and no pin', async () => {
  const looked = await store.nemia(['skills', 'add', repo, '--skill', 'tidy', '--dry-run']);
  assert.equal(looked.code, 0, looked.err);
  assert.match(looked.out, new RegExp(first));
  assert.equal(fs.existsSync(LIBRARY_SKILL), false);
  assert.equal(fs.existsSync(LOCK) && lock().includes(first), false);
});

test('an install is pinned; an update with no name only says what would change; with the name it writes the folder and moves the pin', async () => {
  const added = await store.nemia(['skills', 'add', repo, '--skill', 'tidy']);
  assert.equal(added.code, 0, added.err);
  assert.match(added.out, /tidy/);
  assert.match(added.out, /nemia get skills adapt-a-skill/);
  assert.match(lock(), new RegExp(first));

  write(SKILL, '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it better.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'second');
  const second = git('rev-parse', 'HEAD');

  const before = { library: fs.readFileSync(LIBRARY_SKILL, 'utf8'), lock: lock() };
  const checked = await store.nemia(['skills', 'update']);
  assert.equal(checked.code, 0, checked.err);
  assert.match(checked.out, /SKILL\.md/);
  assert.equal(fs.readFileSync(LIBRARY_SKILL, 'utf8'), before.library, 'the library is as it was');
  assert.equal(lock(), before.lock, 'the pin is as it was');

  const updated = await store.nemia(['skills', 'update', 'tidy']);
  assert.equal(updated.code, 0, updated.err);
  assert.match(updated.out, /SKILL\.md/);
  assert.match(fs.readFileSync(LIBRARY_SKILL, 'utf8'), /Tidy it better/);
  assert.match(lock(), new RegExp(second));
});
