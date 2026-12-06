/**
 * The catalogs over the api, from scratch git repositories for real: `POST /api/catalogs` adds a skill repository and a marketplace, the
 * list answers them (and the same page as a Table), one is read, its trust label is written at its resourceVersion and read back, a write
 * naming another source is a 422, a stale resourceVersion a 409, a skill installed from the repository carries `status.installed.catalog`,
 * and a catalog removed leaves the skill with no catalog. Statuses and fields are asserted, never a sentence.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import type { Catalog, CatalogList, Skill, Table } from 'objects';
import { app } from '../app.ts';

const json = { 'content-type': 'application/json' };
const upstream = scratch('nemia-api-catalogs-repo-');

/** A git repository named `name` holding the files `files` (path to text), and its path. */
function repository(name: string, files: Readonly<Record<string, string>>) {
  const repo = path.join(upstream, name);
  fs.mkdirSync(repo);
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), text);
  }
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  return repo;
}

const skills = repository('skillbox', { 'tidy/SKILL.md': '---\nname: tidy\ndescription: Tidies a folder.\n---\nTidy it.\n' });
const market = repository('market', {
  '.claude-plugin/marketplace.json': JSON.stringify({ name: 'fixture-market', plugins: [{ name: 'alpha', source: './plugins/a' }] }),
});

/** A request of `method` to `url`, with `body` as JSON where given. */
const send = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body?: unknown, accept?: string) =>
  app.request(url, {
    method,
    headers: { ...json, ...(accept === undefined ? {} : { accept }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

test('a catalog added with a trailing slash is the repository a skill installed without one is from, and is held once', async () => {
  const sweeps = repository('sweeps', { 'sweep/SKILL.md': '---\nname: sweep\ndescription: Sweeps up.\n---\nSweep.\n' });
  const added = await send('POST', '/api/catalogs', { source: `${sweeps}/`, trust: 'trusted' });
  assert.equal(added.status, 201, await added.clone().text());
  assert.equal(
    (await send('POST', '/api/catalogs', { source: sweeps })).status,
    409,
    'the same repository typed another way is held already',
  );
  const installed = await send('POST', '/api/skills/install', { source: sweeps, skill: 'sweep' });
  assert.equal(installed.status, 201, await installed.clone().text());
  assert.deepEqual(((await installed.json()) as Skill).status.installed?.catalog, { name: 'sweeps', trust: 'trusted' });
  const read = (await (await send('GET', '/api/catalogs/sweeps')).json()) as Catalog;
  assert.deepEqual(
    read.status.items.map((item) => item.installed),
    [true],
  );
  assert.equal((await send('DELETE', '/api/catalogs/sweeps')).status, 200);
});

test('a catalog is added, listed, read and given a trust label, which an installed skill then carries, until the catalog is removed', async () => {
  const added = await send('POST', '/api/catalogs', { source: skills, trust: 'trusted' });
  assert.equal(added.status, 201, await added.clone().text());
  const box = (await added.json()) as Catalog;
  assert.deepEqual([box.kind, box.metadata.name, box.status.shape, box.spec.trust], ['Catalog', 'skillbox', 'skills', 'trusted']);
  assert.deepEqual(
    box.status.items.map((item) => [item.name, item.kind, item.installed]),
    [['tidy', 'skill', false]],
  );
  assert.equal((await send('POST', '/api/catalogs', { source: market })).status, 201);

  const listed = (await (await send('GET', '/api/catalogs')).json()) as CatalogList;
  assert.deepEqual(listed.items.map((c) => c.metadata.name).sort(), ['fixture-market', 'skillbox']);
  const table = (await (await send('GET', '/api/catalogs', undefined, 'application/json;as=Table;g=meta.k8s.io;v=v1')).json()) as Table;
  assert.equal(table.kind, 'Table');
  assert.equal(table.rows.length, 2);

  const read = (await (await send('GET', '/api/catalogs/skillbox')).json()) as Catalog;
  assert.equal(read.metadata.resourceVersion, box.metadata.resourceVersion);
  const moved = await send('PUT', '/api/catalogs/skillbox', {
    metadata: { name: 'skillbox', resourceVersion: read.metadata.resourceVersion },
    spec: { ...read.spec, trust: 'official' },
  });
  assert.equal(moved.status, 200, await moved.clone().text());
  assert.equal(((await moved.json()) as Catalog).spec.trust, 'official');

  const stale = await send('PUT', '/api/catalogs/skillbox', {
    metadata: { name: 'skillbox', resourceVersion: read.metadata.resourceVersion },
    spec: { ...read.spec, trust: 'unreviewed' },
  });
  assert.equal(stale.status, 409);
  const elsewhere = await send('PUT', '/api/catalogs/skillbox', {
    metadata: { name: 'skillbox' },
    spec: { source: market, trust: 'official' },
  });
  assert.equal(elsewhere.status, 422);
  assert.equal((await send('POST', '/api/catalogs', { source: skills })).status, 409);
  assert.equal((await send('GET', '/api/catalogs/nope')).status, 404);

  const installed = await send('POST', '/api/skills/install', { source: skills, skill: 'tidy' });
  assert.equal(installed.status, 201, await installed.clone().text());
  assert.deepEqual(((await installed.json()) as Skill).status.installed?.catalog, { name: 'skillbox', trust: 'official' });
  assert.deepEqual(
    ((await (await send('GET', '/api/catalogs/skillbox')).json()) as Catalog).status.items.map((item) => item.installed),
    [true],
  );

  assert.equal((await send('DELETE', '/api/catalogs/skillbox')).status, 200);
  const after = (await (await send('GET', '/api/skills/tidy')).json()) as Skill;
  assert.equal(after.status.installed?.catalog, undefined);
  assert.equal(fs.existsSync(path.join(root, 'workflows', 'skills', 'tidy', 'SKILL.md')), true, 'the skill stays installed');
});
