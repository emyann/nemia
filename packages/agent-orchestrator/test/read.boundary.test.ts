/**
 * `read` of the git place (`place/git/verbs/read.ts`) on what the test place cannot hold, against scratch repositories: bytes that are no
 * text, handed whole by both ways of asking; a link, a path through one and a repository recorded inside; names git would read as a
 * pattern; and how many processes a question starts, which its paths do not change. The walks both places share are `place-walks.ts`'s.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { test } from 'vitest';
import { scratch } from 'test-kit/scratch';
import { gitPlace } from '../place/git/place.ts';
import type { PathAt, PlaceOutcome, PlaceRequests } from '../src/place/place.ts';
import { GIT_ENV, gitWorld } from './git-world.ts';

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: GIT_ENV, encoding: 'utf8' }).trim();

/** A repository on `main` whose one commit holds `files`. */
const repoOf = (files: Readonly<Record<string, string>>) => {
  const root = scratch('wf-read-');
  gitWorld.repository(root, files);
  return root;
};

/** What the first commit asked holds at each path, of a `read` that answered. */
const heldIn = (outcome: PlaceOutcome<'read'>) => {
  assert.ok('answer' in outcome, JSON.stringify(outcome));
  const [held] = Object.values(outcome.answer.at);
  assert.ok(held, 'the place has the commit');
  return held;
};

/** The text of a file read with its bytes; its kind, for anything else. */
const textOf = (one: PathAt | undefined) => (one?.kind === 'file' && one.bytes ? Buffer.from(one.bytes).toString('utf8') : one?.kind);

test('a file of every byte there is comes back byte for byte, by both ways of asking', async () => {
  const bytes = Buffer.from(Array.from({ length: 1024 }, (_, i) => i % 256));
  const root = repoOf({ 'a.txt': 'one\n' });
  fs.writeFileSync(path.join(root, 'shot.png'), bytes);
  const at = gitWorld.commit(root, 'a picture');
  const request = { repo: root, at: [at], paths: ['a.txt', 'shot.png', 'a.txt'], most: 1024 };
  const place = gitPlace({ env: GIT_ENV });
  for (const outcome of [place.askNow('read', request), await Effect.runPromise(place.ask('read', request))]) {
    const held = heldIn(outcome);
    const shot = held['shot.png'];
    assert.ok(shot?.kind === 'file' && shot.bytes);
    assert.ok(Buffer.from(shot.bytes).equals(bytes));
    assert.equal(textOf(held['a.txt']), 'one\n', 'and what is printed beside it is cut apart from it');
  }
});

test('a link is a link and never followed, a path through one is absent, and a repository inside this one is neither file nor directory', () => {
  const root = repoOf({ 'dir/in.txt': 'x\n' });
  fs.symlinkSync('dir/in.txt', path.join(root, 'link.txt'));
  fs.symlinkSync('dir', path.join(root, 'way'));
  git(root, 'add', '-A');
  git(root, 'update-index', '--add', '--cacheinfo', `160000,${git(root, 'rev-parse', 'HEAD')},nested`);
  git(root, 'commit', '-q', '-m', 'links');
  const paths = ['link.txt', 'way', 'way/in.txt', 'nested', 'nested/in.txt', 'dir', 'dir/in.txt'];
  const held = heldIn(gitPlace({ env: GIT_ENV }).askNow('read', { repo: root, at: ['main'], paths, most: null }));
  assert.deepEqual(
    paths.map((p) => held[p]?.kind),
    ['link', 'link', 'absent', 'other', 'absent', 'directory', 'file'],
  );
});

test('a name with a space, an accent or a sign git reads as a pattern is read as written, and matches no other file', () => {
  const names = ['a b.png', 'é.png', '*', ':(top)a.png', '[a].png', '-l'];
  const root = repoOf(Object.fromEntries([...names, 'a.png'].map((name) => [name, `of ${name}`])));
  const held = heldIn(gitPlace({ env: GIT_ENV }).askNow('read', { repo: root, at: ['main'], paths: [...names, '*.png'], most: 99 }));
  assert.deepEqual(
    [...names, '*.png'].map((name) => textOf(held[name])),
    [...names.map((name) => `of ${name}`), 'absent'],
  );
});

test('fifty paths at two commits start as many processes as one path does, with their bytes and without', () => {
  const names = Array.from({ length: 50 }, (_, i) => `shots/${i}.png`);
  const root = repoOf(Object.fromEntries(names.map((name) => [name, name])));
  gitWorld.branch(root, 'work', Object.fromEntries(names.map((name) => [name, `${name} again`])));
  const startedBy = (paths: PlaceRequests['read']['paths'], most: number | null) => {
    let started = 0;
    const place = gitPlace({ env: GIT_ENV, started: () => (started += 1) });
    assert.equal(Object.keys(heldIn(place.askNow('read', { repo: root, at: ['main', 'work'], paths, most }))).length, paths.length);
    return started;
  };
  for (const most of [null, 99]) {
    const one = startedBy(names.slice(0, 1), most);
    assert.ok(one > 0);
    assert.equal(startedBy(names, most), one, `with ${most === null ? 'no bytes' : 'bytes'}`);
  }
});
