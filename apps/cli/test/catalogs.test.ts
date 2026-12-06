/**
 * `nemia catalogs add`, `get catalogs` and `catalogs trust` typed against a served store, the sources two scratch git
 * repositories, one of each shape: both are added by their path, listed with their trust labels, and a label set is read back; an unknown
 * label is refused before any request is made.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-catalogs-', () => {});
afterAll(store.stop);

const upstream = scratch('nemia-catalogs-upstream-');

/** A git repository named `name` holding the files `files` (path to text), and its path. */
function repository(name: string, files: Readonly<Record<string, string>>) {
  const repo = path.join(upstream, name);
  fs.mkdirSync(repo);
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  for (const [file, text] of Object.entries(files)) write(path.join(repo, file), text);
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  return repo;
}

const market = repository('market', {
  '.claude-plugin/marketplace.json': JSON.stringify({ name: 'fixture-market', plugins: [{ name: 'alpha', source: './plugins/a' }] }),
});
const skills = repository('skillbox', { 'tidy/SKILL.md': '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it.\n' });

test('both shapes are added, listed with their trust labels, and a label set is read back with its items', async () => {
  const first = await store.nemia(['catalogs', 'add', market, '--trust', 'trusted']);
  assert.equal(first.code, 0, first.err);
  assert.match(first.out, /fixture-market.*plugin marketplace.*1 items.*trust: trusted/);
  const second = await store.nemia(['catalogs', 'add', skills]);
  assert.equal(second.code, 0, second.err);
  assert.match(second.out, /skillbox.*skill repository.*trust: unreviewed/);

  const listed = await store.nemia(['get', 'catalogs']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /fixture-market\s+trusted\s+marketplace/);
  assert.match(listed.out, /skillbox\s+unreviewed\s+skills/);

  const set = await store.nemia(['catalogs', 'trust', 'skillbox', 'official']);
  assert.equal(set.code, 0, set.err);
  const one = await store.nemia(['get', 'catalog', 'skillbox', '-o', 'yaml']);
  assert.equal(one.code, 0, one.err);
  assert.match(one.out, /trust: official/);
  assert.match(one.out, /name: tidy/);
  assert.match(one.out, /kind: skill/);
});

test('REFUSED: an unknown trust label is refused before a request is made, naming the three', async () => {
  const bad = await store.nemia(['catalogs', 'add', skills, '--trust', 'safe']);
  assert.notEqual(bad.code, 0);
  assert.match(bad.err, /official, trusted or unreviewed/);
  const again = await store.nemia(['catalogs', 'add', skills]);
  assert.notEqual(again.code, 0);
  assert.match(again.err, /nemia catalogs update skillbox/);
});
