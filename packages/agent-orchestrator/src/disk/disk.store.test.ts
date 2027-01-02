/**
 * The store's root listed for a sweep (`storeRoots`) and the room on its file system (`storeFree`), on a store of scratch. One table,
 * its rows in order: the first finds no store.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { HARNESSES } from '../harness/harness.ts';
import { STORE_FILES } from '../store-files/index.ts';
import { storeFree, storeRoots } from './disk.store.ts';

const ROOT = path.join(scratch('wf-disk-store-'), 'store');

/** A file at `at`, under the store. */
const file = (...at: string[]) => {
  fs.mkdirSync(path.dirname(path.join(ROOT, ...at)), { recursive: true });
  fs.writeFileSync(path.join(ROOT, ...at), 'x');
};

describe("`storeRoots` and `storeFree`: the roots a sweep walks, and the room on the store's file system", () => {
  test('REFUSED: a store whose root does not list has no roots, and says so', () => {
    assert.throws(
      () => storeRoots(ROOT),
      (err: NodeJS.ErrnoException) => err.code === 'ENOENT' && err.path === ROOT,
    );
  });
  test('the roots are the store itself alone, each name under it by its part, and each name under a part kept by run', () => {
    file('runs', 'a', 'artifacts', 'p.png');
    file('runs', 'a.json');
    file('runs', 'a.asks', 'approve-land-1');
    file('worktrees', 'a', 'design', 'f');
    file('engine', 'runs', 'deep');
    file('checks', 'a-work-check.stdout');
    file('metrics', 'minute', 'd.jsonl');
    file('inbox', 'card.md');
    file('feed.jsonl');
    const held = (...at: string[]) => fs.lstatSync(path.join(ROOT, ...at)).blocks * 512;
    const roots = storeRoots(ROOT).map((root) => ({ ...root, path: path.relative(ROOT, root.path) }));
    const sorted = roots.sort((x, y) => x.path.localeCompare(y.path));
    assert.deepEqual(sorted, [
      { part: 'other', kind: 'other', path: '', own: held() },
      { part: 'checks', kind: 'checks', path: 'checks' },
      { part: 'engine', kind: 'engine-other', path: 'engine' },
      { part: 'other', kind: 'other', path: 'feed.jsonl' },
      { part: 'other', kind: 'other', path: 'inbox' },
      { part: 'series', kind: 'series', path: 'metrics' },
      { part: 'runs', kind: 'runs-other', path: 'runs', own: held('runs') },
      { part: 'runs', kind: 'runs-other', name: 'a', path: 'runs/a' },
      { part: 'runs', kind: 'marks', name: 'a.asks', path: 'runs/a.asks' },
      { part: 'runs', kind: 'records', name: 'a.json', path: 'runs/a.json' },
      { part: 'worktrees', kind: 'checkout', path: 'worktrees', own: held('worktrees') },
      { part: 'worktrees', kind: 'checkout', name: 'a', path: 'worktrees/a' },
    ]);
  });
  test('a name Nemia does not know is said by its name, and no name it writes nor the file a write makes first is', () => {
    const home = scratch('wf-disk-unknown-');
    const known = Object.keys(STORE_FILES).map((at) => (at.split('/')[0] ?? '').replace('<harness>', HARNESSES[0] ?? ''));
    for (const name of [...known, '.store.json.12.ab.tmp']) fs.writeFileSync(path.join(home, name), 'x');
    const strangers = () =>
      storeRoots(home).flatMap((root) => (root.kind === 'unknown' ? [[root.item?.name, path.relative(home, root.path)]] : []));
    assert.deepEqual(strangers(), []);
    for (const name of ['backups', 'revisions', 'someone-token']) fs.writeFileSync(path.join(home, name), 'x');
    assert.deepEqual(
      strangers().sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      [
        ['backups', 'backups'],
        ['revisions', 'revisions'],
        ['someone-token', 'someone-token'],
      ],
    );
  });
  test('each release is a root by its tag and where it stands, newest first, and a folder beside them with no release file is unknown', () => {
    const home = scratch('wf-disk-releases-');
    const releases = path.join(home, 'releases');
    const release = (tag: string, builtAt: string) => {
      fs.mkdirSync(path.join(releases, tag), { recursive: true });
      fs.writeFileSync(path.join(releases, tag, 'release.json'), JSON.stringify({ tag, commit: 'c', source: 's', builtAt }));
    };
    for (const n of [1, 2, 3, 4]) release(`v${n}`, `2027-01-0${n}T00:00:00.000Z`);
    for (const name of ['mine', '.logs']) fs.mkdirSync(path.join(releases, name));
    fs.writeFileSync(path.join(releases, 'latest.json'), '{}');
    const read = () =>
      storeRoots(home)
        .filter((root) => root.path.startsWith(releases))
        .map((root) => [path.relative(releases, root.path), root.kind, root.item?.name, root.item?.stands]);
    assert.deepEqual(read().slice(1, 5), [
      ['v4', 'old-release', 'v4', 'Unpointed'],
      ['v3', 'old-release', 'v3', 'Unpointed'],
      ['v2', 'old-release', 'v2', 'Unpointed'],
      ['v1', 'old-release', 'v1', 'Unpointed'],
    ]);
    fs.symlinkSync('v2', path.join(releases, 'current'));
    const roots = read();
    assert.deepEqual(roots.slice(1, 5), [
      ['v4', 'old-release', 'v4', 'Newest'],
      ['v3', 'old-release', 'v3', 'Newest'],
      ['v2', 'release', 'v2', 'Current'],
      ['v1', 'old-release', 'v1', 'Older'],
    ]);
    assert.deepEqual(
      roots.slice(5).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      [
        ['.logs', 'other', undefined, undefined],
        ['current', 'other', undefined, undefined],
        ['latest.json', 'other', undefined, undefined],
        ['mine', 'unknown', 'releases/mine', undefined],
      ],
    );
    fs.writeFileSync(path.join(releases, 'v2', 'release.json'), '');
    assert.deepEqual(
      read()
        .filter(([name]) => name === 'v2' || name === 'mine' || name === 'v4')
        .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      [
        ['mine', 'unknown', 'releases/mine', undefined],
        ['v2', 'release', 'v2', 'Current'],
        ['v4', 'old-release', 'v4', 'Unpointed'],
      ],
      'the release in use is so though its file does not read, and the sweep then removes no other',
    );
  });
  test('a part kept by run that does not list is one root whole, for the walk to say unread', () => {
    fs.rmSync(path.join(ROOT, 'worktrees'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'worktrees'), 'no folder');
    assert.deepEqual(
      storeRoots(ROOT).filter((root) => root.part === 'worktrees'),
      [{ part: 'worktrees', kind: 'checkout', path: path.join(ROOT, 'worktrees') }],
    );
  });
  test('the room on the store’s file system is no more than its size', () => {
    const { free, size } = storeFree(ROOT);
    assert.ok(Number.isSafeInteger(free) && Number.isSafeInteger(size), `${free} of ${size}`);
    assert.ok(free >= 0 && size > 0 && free <= size, `${free} of ${size}`);
  });
});
