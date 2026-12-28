/**
 * The catalogs over the api, from scratch git repositories for real: `POST /api/catalogs` adds a skill repository and a marketplace, the
 * list answers them (and the same page as a Table), one is read, its trust label is written at its resourceVersion and read back, a write
 * naming another source is a 422, a stale resourceVersion a 409, a dry run writes nothing, a skill installed from the repository carries
 * `status.installed.catalog`, and a catalog removed leaves the skill with no catalog. Statuses and fields are asserted, never a sentence.
 */
import { PERSON_TOKEN, root } from '../../test/harness.ts';
import { test } from 'vitest';
import { Layer, Schema } from 'effect';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import {
  WatchedObject,
  watchEventOf,
  type Catalog,
  type CatalogList,
  type PluginInstalled,
  type PluginUpdated,
  type Skill,
  type Table,
} from 'objects';
import { app, appOf, liveOf } from '../app.ts';
import { Beats } from '../layer.ts';
import { askedOver } from '../../test/general-call.ts';
import { until } from '../../test/waits.ts';
import { definitionsIndexed } from 'agent-orchestrator/testing';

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

test("a catalog's trust is written through the port's apply, and a dry run of it writes nothing", async () => {
  const labelled = repository('labelled', { 'fold/SKILL.md': '---\nname: fold\ndescription: Folds.\n---\nFold.\n' });
  assert.equal((await send('POST', '/api/catalogs', { source: labelled })).status, 201);
  const asked = askedOver(() => app, PERSON_TOKEN);
  const read = async () => (await (await send('GET', '/api/catalogs/labelled')).json()) as Catalog;
  const catalog = await read();
  const object = { ...catalog, spec: { ...catalog.spec, trust: 'trusted' } };
  await asked('apply', { object, dryRun: true });
  assert.equal((await read()).spec.trust, 'unreviewed');
  const { result } = await asked('apply', { object });
  assert.notEqual(result.isError, true, JSON.stringify(result.content));
  assert.equal((await read()).spec.trust, 'trusted');
  assert.equal((await send('DELETE', '/api/catalogs/labelled')).status, 200);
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

test('a trust label put with ?dryRun=All answers the new label and leaves the catalog as it was; a stale one is refused as the real write is', async () => {
  const brooms = repository('brooms', { 'broom/SKILL.md': '---\nname: broom\ndescription: Brooms.\n---\nBroom.\n' });
  assert.equal((await send('POST', '/api/catalogs', { source: brooms, trust: 'trusted' })).status, 201);
  const read = async () => (await (await send('GET', '/api/catalogs/brooms')).json()) as Catalog;
  const before = await read();
  const spec = { ...before.spec, trust: 'official' };
  const { resourceVersion } = before.metadata;
  const dry = await send('PUT', '/api/catalogs/brooms?dryRun=All', { metadata: { resourceVersion }, spec });
  assert.equal(dry.status, 200, await dry.clone().text());
  assert.equal(((await dry.json()) as Catalog).spec.trust, 'official');
  assert.deepEqual(await read(), before);
  assert.equal((await send('PUT', '/api/catalogs/brooms?dryRun=All', { metadata: { resourceVersion: '0' }, spec })).status, 409);
  assert.equal((await send('DELETE', '/api/catalogs/brooms')).status, 200);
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

test('a plugin of a marketplace is installed (201) with each part it left out named, then judged by a dry-run update that writes nothing', async () => {
  const kit = repository('kitmarket', {
    '.claude-plugin/marketplace.json': JSON.stringify({ name: 'kitmarket', plugins: [{ name: 'kit', source: './kit' }] }),
    'kit/skills/greet/SKILL.md': '---\nname: greet\ndescription: Greets.\n---\nSay hello.\n',
    'kit/hooks/hooks.json': JSON.stringify({ hooks: { PostToolUse: [] } }),
  });
  assert.equal((await send('POST', '/api/catalogs', { source: kit })).status, 201);
  const made = await send('POST', '/api/catalogs/kitmarket/install', { plugin: 'kit' });
  assert.equal(made.status, 201, await made.clone().text());
  const done = (await made.json()) as PluginInstalled;
  assert.deepEqual([done.plugin, done.skills, done.servers], ['kit@kitmarket', ['greet'], []]);
  assert.deepEqual(
    done.left.map((l) => [l.kind, l.name, l.reason]),
    [['hook', 'PostToolUse', 'not-installed']],
  );
  assert.equal((await send('POST', '/api/catalogs/kitmarket/install', { plugin: 'kit' })).status, 409, 'installed already');
  const dry = await send('POST', '/api/catalogs/kitmarket/plugins/kit/update', { dryRun: true });
  assert.equal(dry.status, 200, await dry.clone().text());
  const judged = (await dry.json()) as PluginUpdated;
  assert.deepEqual([judged.kind, judged.parts.map((p) => p.change)], ['current', ['same']]);
  assert.equal((await send('POST', '/api/catalogs/kitmarket/plugins/ghost/update', {})).status, 404);
  assert.equal((await send('DELETE', '/api/catalogs/kitmarket')).status, 200);
});

const WatchEvent = watchEventOf(WatchedObject);

test('a label set on a catalog moves the skills installed from it: a watch of the skills from before it is sent the skill MODIFIED at a higher resourceVersion', async (t) => {
  const watched = appOf(
    Layer.merge(liveOf(), Layer.succeed(Beats)({ ...Beats.defaultValue(), watch: '50 millis', feed: '50 millis' })),
  ).app;
  const wipes = repository('wipes', { 'wipe/SKILL.md': '---\nname: wipe\ndescription: Wipes.\n---\nWipe.\n' });
  assert.equal((await send('POST', '/api/catalogs', { source: wipes })).status, 201);
  assert.equal((await send('POST', '/api/skills/install', { source: wipes, skill: 'wipe' })).status, 201);
  await definitionsIndexed(root);
  const before = (await (await send('GET', '/api/skills/wipe')).json()) as Skill;
  const list = (await (await send('GET', '/api/skills')).json()) as { metadata: { resourceVersion: string } };

  const gone = new AbortController();
  const res = await watched.request(`/api/skills?watch=true&resourceVersion=${list.metadata.resourceVersion}`, { signal: gone.signal });
  assert.equal(res.status, 200);
  const events: (typeof WatchEvent.Type)[] = [];
  const reader = res.body?.getReader();
  assert.ok(reader, 'the stream has a body');
  const decoder = new TextDecoder();
  let held = '';
  const read = (async () => {
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done) return;
      held += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = held.indexOf('\n\n')) !== -1) {
        const data = held
          .slice(0, end)
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        held = held.slice(end + 2);
        if (data !== '') events.push(Schema.decodeUnknownSync(Schema.fromJsonString(WatchEvent))(data));
      }
    }
  })();
  try {
    await until(t, () => events.some((e) => e.type === 'BOOKMARK'), 'the first BOOKMARK', { everyMs: 20 });
    const catalog = (await (await send('GET', '/api/catalogs/wipes')).json()) as Catalog;
    const moved = await send('PUT', '/api/catalogs/wipes', {
      metadata: { name: 'wipes', resourceVersion: catalog.metadata.resourceVersion },
      spec: { ...catalog.spec, trust: 'official' },
    });
    assert.equal(moved.status, 200, await moved.clone().text());
    await until(
      t,
      () => events.some((e) => e.type === 'MODIFIED' && e.object.metadata.name === 'wipe'),
      'the skill arrives MODIFIED after the label was set',
      { everyMs: 20 },
    );
    const sent = events.find((e) => e.type === 'MODIFIED' && e.object.metadata.name === 'wipe');
    assert.ok(sent?.type === 'MODIFIED');
    assert.ok(Number(sent.object.metadata.resourceVersion) > Number(before.metadata.resourceVersion), 'at a revision past the one read');
  } finally {
    gone.abort();
    await reader.cancel().catch(() => undefined);
    await read;
    await send('DELETE', '/api/catalogs/wipes');
  }
});
