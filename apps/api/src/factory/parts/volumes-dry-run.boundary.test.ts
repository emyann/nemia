/**
 * What a Volume PUT does on real repositories and a real place (`factory/parts/volumes.ts`): a dry run clones nothing and trusts nothing,
 * a real write refuses a URL under the wrong name before it clones, and a mark flipped through one add beside a switch the write
 * refuses is never written.
 */
import { root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { addFactory, recordText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { app } from '../../app.ts';

const json = { 'content-type': 'application/json' };
const gitRepo = (prefix: string) => {
  const repo = scratch(prefix);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
  execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: repo });
  return repo;
};
const nameOf = (folder: string) => path.basename(folder).toLowerCase();
const RECORD = '/registry/factories/dryforge';
const held = () => recordText(root, RECORD) ?? '';
const send = (method: string, name: string, query: string, spec?: Record<string, unknown>) =>
  app.request(`/api/namespaces/dryforge/volumes/${name}${query}`, {
    method,
    headers: json,
    ...(spec === undefined ? {} : { body: JSON.stringify({ metadata: {}, spec }) }),
  });
const trustFile = path.join(root, 'factories', 'dryforge', 'harness', 'claude', '.claude.json');
const cloned = path.join(root, 'clones', 'example.com', 'o', 'r');

type Body = { reason?: string; details?: unknown; spec?: { readOnly: boolean }; status?: { present?: boolean } };
const body = async (res: Response) => (await res.json()) as Body;

const fresh = gitRepo('nemia-api-volumes-dry-fresh-');
const flipped = gitRepo('nemia-api-volumes-dry-flip-');
const writable = gitRepo('nemia-api-volumes-dry-rw-');
addFactory({ name: 'dryforge', volumes: [`${flipped}:ro`, `${writable}:rw`] });

describe('a dry run of a writable volume clones nothing and trusts nothing', () => {
  test('a new writable repository answers the Volume and leaves no trust and no write', async () => {
    const before = held();
    const dry = await send('PUT', nameOf(fresh), '?dryRun=All', { path: fresh, readOnly: false });
    assert.equal(dry.status, 200);
    assert.equal((await body(dry)).spec?.readOnly, false);
    assert.equal(held(), before);
    assert.equal(fs.existsSync(trustFile), false, 'no trust was asked');
    assert.equal((await send('GET', nameOf(fresh), '')).status, 404);
  });
  test('a new writable URL answers the Volume, not present, and nothing is cloned', async () => {
    const before = held();
    const dry = await send('PUT', 'r', '?dryRun=All', { path: 'https://example.com/o/r.git', readOnly: false });
    assert.equal(dry.status, 200);
    const volume = await body(dry);
    assert.deepEqual([volume.spec?.readOnly, volume.status?.present], [false, false]);
    assert.equal(held(), before);
    assert.equal(fs.existsSync(cloned), false, 'no clone was made');
  });
});

describe('REFUSED: a URL volume is refused before anything is cloned', () => {
  test('under a name it would not be stored under, dry or real', async () => {
    const before = held();
    for (const query of ['?dryRun=All', '']) {
      const answer = await send('PUT', 'wrong', query, { path: 'https://example.com/o/r.git', readOnly: false });
      assert.equal(answer.status, 422);
    }
    assert.equal(held(), before);
    assert.equal(fs.existsSync(cloned), false, 'no clone was made');
  });
  test('that carries a password, dry or real', async () => {
    const before = held();
    const spec = { path: 'https://u:p@example.com/o/r.git', readOnly: false };
    const dry = await send('PUT', 'r', '?dryRun=All', spec);
    const real = await send('PUT', 'r', '', spec);
    assert.deepEqual([dry.status, real.status], [422, 422]);
    assert.deepEqual(await body(dry), await body(real));
    assert.equal(held(), before);
  });
});

describe('a mark flipped on a held repository is one write', () => {
  const at = nameOf(flipped);
  test('REFUSED: beside a dependency skills path the write refuses, the mark is not written', async () => {
    const before = held();
    for (const query of ['?dryRun=All', ''])
      assert.equal((await send('PUT', at, query, { path: flipped, readOnly: false, dependencySkills: ['../x'] })).status, 422);
    assert.equal(held(), before);
  });
  test('a dry flip answers the new mark and writes nothing; the real flip writes it', async () => {
    const before = held();
    const dry = await send('PUT', at, '?dryRun=All', { path: flipped, readOnly: false, claudeMd: true });
    assert.equal(dry.status, 200);
    assert.equal((await body(dry)).spec?.readOnly, false);
    assert.equal(held(), before);
    const real = await send('PUT', at, '?noTrust=true', { path: flipped, readOnly: false, claudeMd: true });
    assert.equal(real.status, 200);
    assert.equal((await body(real)).spec?.readOnly, false);
    assert.notEqual(held(), before);
  });
  test('a held writable repository flipped read-only beside a refused path is refused and kept', async () => {
    const before = held();
    const answer = await send('PUT', nameOf(writable), '', { path: writable, readOnly: true, dependencySkills: ['../x'] });
    assert.equal(answer.status, 422);
    assert.equal(held(), before);
  });
});
