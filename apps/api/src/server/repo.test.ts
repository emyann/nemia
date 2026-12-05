/** `repoOf`, the folder the daemon's pass ticks in, and `HOME_REPO`, the checkout the api's source is in (repo.ts). */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { HOME_REPO, repoOf } from './repo.ts';

/** Whether `at` is a folder on disk. */
const isFolder = (at: string) => fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** Whether `dir` is the checkout: the folder whose `package.json` declares the workspaces. */
const isCheckout = (dir: string) => {
  const file = path.join(dir, 'package.json');
  return fs.existsSync(file) && Array.isArray((JSON.parse(fs.readFileSync(file, 'utf8')) as { workspaces?: unknown }).workspaces);
};

test("HOME_REPO, built from repo.ts's own place, is the checkout: a `..` too few or too many is refused", () => {
  assert.equal(isCheckout(path.join(HOME_REPO, 'apps', 'api')), false, "the api's own package.json declares no workspaces");
  assert.equal(isCheckout(path.join(HOME_REPO, 'apps')), false, 'apps/ has no package.json');
  assert.ok(isCheckout(HOME_REPO), `${HOME_REPO} is not the checkout: repo.ts builds it from its own folder, so a move changes its \`..\``);
});

test("unset, repoOf is the api's own checkout; an install serves the folder it was built from", () => {
  assert.equal(repoOf({}, isFolder), HOME_REPO);
  assert.equal(repoOf({ HKB_REPO: '  ' }, isFolder), HOME_REPO);
  assert.equal(repoOf({ HKB_REPO: 'elsewhere' }, isFolder), path.resolve('elsewhere'));
  const built = scratch('nemia-api-built-from-');
  const install = { kind: 'install', root: '/s/releases/v1', tag: 'v1', commit: 'abc', source: built, builtAt: '' } as const;
  assert.equal(repoOf({}, isFolder, install), built, 'an install built from a checkout serves that folder, not its own');
  assert.equal(repoOf({ HKB_REPO: 'elsewhere' }, isFolder, install), path.resolve('elsewhere'), 'HKB_REPO first');
  const archived = { ...install, source: 'https://github.com/emyann/nemia/releases', from: 'archive' } as const;
  assert.equal(
    repoOf({}, isFolder, archived),
    undefined,
    'an install unpacked from an archive has none: its source is an address, never a folder',
  );
  assert.equal(repoOf({}, isFolder, { ...install, source: path.join(built, 'gone') }), undefined, 'nor a folder that is not there');
  assert.equal(repoOf({}, isFolder, { kind: 'checkout', root: '/elsewhere' }), HOME_REPO, 'a checkout serves its own');
  assert.ok(fs.existsSync(path.join(HOME_REPO, 'CLAUDE.md')), `${HOME_REPO} is the checkout`);
});
