/**
 * What the reads of a factory's repository do around their laws (`contracts/repository-asked.contract.ts`): the wiring to the place, the
 * memory of fetches on a steered clock, and one refusal of each cause. On the test place, a repository cloned from another, so its base
 * branch follows a remote, under one factory of this file's store.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { TestClock } from 'effect/testing';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { placedIn } from '../cli/flags.ts';
import type { Env } from '../config/config.store.ts';
import { engineOf } from '../runtime-client.ts';
import { runWith, type Place, type Refusal } from '../runner.ts';
import type { EngineService } from '../runtime-client.ts';
import type { PlaceService } from '../place/place.store.ts';
import type { StoreRoot } from '../config/root.store.ts';
import type { StoreConfig } from '../config/config.store.ts';
import { addFactoryAt, keepSteps, plantRun } from '../../testing.ts';
import { fetchMemo } from './fetched.store.ts';
import { REPOSITORY_COMMITS, REPOSITORY_CONTENT, REPOSITORY_FILES, REPOSITORY_LINES, REPOSITORY_SEARCH } from './repository.verb.ts';

const DATA = scratch('wf-repository-');

/** A factory `mill` on a clone, `app`, of a repository of three files, one of them binary: the fetches asked of its place are counted, and
 * `planted` leaves a run of it, its work on the branches given, a step each. */
function standing() {
  const ROOT = scratch('wf-repository-store-');
  const env: Env = { ...process.env, WF_ROOT: ROOT };
  const at = fs.mkdtempSync(path.join(DATA, 'at-'));
  const { place, world } = testPlace();
  const origin = path.join(at, 'origin');
  fs.mkdirSync(origin);
  world.repository(origin, { 'a.txt': 'one\ntwo\n', 'src/b.txt': 'two\n', 'c.bin': 'a\0b' });
  const app = path.join(at, 'app');
  assert.ok('answer' in place.askNow('clone', { url: `file://${origin}`, into: app }));
  const docs = path.join(at, 'docs');
  fs.mkdirSync(docs);
  addFactoryAt(ROOT, { name: 'mill', volumes: [`${app}:rw`, `${docs}:ro`] });
  let fetched = 0;
  const counted: Place = {
    ...place,
    ask: (verb, request) => {
      if (verb === 'fetch') fetched += 1;
      return place.ask(verb, request);
    },
  };
  const run = <A, E>(program: Effect.Effect<A, E, EngineService | PlaceService | StoreRoot | StoreConfig>) =>
    runWith(engineOf(testEngine().layer), placedIn(env, counted, program));
  const planted = (id: string, more: Record<string, unknown>, branches: readonly string[] = []) =>
    plantRun(
      ROOT,
      id,
      JSON.stringify({
        id,
        brief: 'Read it',
        workflowDir: path.join(ROOT, 'none'),
        createdAt: '2026-12-01T00:00:00.000Z',
        repo: app,
        workspace: app,
        baseRef: world.head(app),
        branch: 'main',
        isolate: true,
        factory: 'mill',
        stepsFiles: keepSteps(
          ROOT,
          (branches.length ? branches : ['']).map((_, i) => ({ name: `s${i}`, kind: 'step' as const, after: [], body: 'Read.' })),
        ),
        steps: Object.fromEntries(branches.map((branch, i) => [`s${i}`, { taskId: `t-${id}-${i}`, branch }])),
        ...more,
      }),
    );
  return { world, origin, app, at, run, planted, fetched: () => fetched };
}

const APP = { namespace: 'mill', name: 'app' };

/** `answer`, which the place was heard for. */
function heard<A extends object>(answer: A) {
  assert.ok(!('unheard' in answer), 'the place was heard');
  return answer as Exclude<A, { unheard: string }>;
}

test('a file changed and one never added read as committed, or not at all', async () => {
  const s = standing();
  fs.writeFileSync(path.join(s.app, 'a.txt'), 'changed\n');
  fs.writeFileSync(path.join(s.app, 'new.txt'), 'new\n');
  const read = heard(await s.run(REPOSITORY_LINES.handler({ ...APP, file: 'a.txt' })));
  assert.deepEqual(
    read.lines.map((line) => line.text),
    ['one', 'two'],
  );
  assert.equal(read.at.commit, s.world.head(s.app));
  const listed = heard(await s.run(REPOSITORY_FILES.handler({ ...APP, match: '**' })));
  assert.deepEqual(
    listed.items.map((item) => item.path),
    ['a.txt', 'c.bin', 'src/b.txt'],
  );
});

test('the base branch is fetched once for reads that come together and for a minute after, then again; an origin gone is said', async () => {
  const s = standing();
  const said = await s.run(
    Effect.gen(function* () {
      const kept = { fetches: yield* fetchMemo() };
      const base = REPOSITORY_LINES.handler({ ...APP, file: 'a.txt' }, kept);
      const [first] = yield* Effect.all([base, base], { concurrency: 'unbounded' });
      const together = s.fetched();
      yield* TestClock.adjust('59 seconds');
      yield* base;
      const within = s.fetched();
      s.world.branch(s.origin, 'main', { 'a.txt': 'three\n' });
      yield* TestClock.adjust('1 second');
      const second = yield* base;
      const after = s.fetched();
      fs.renameSync(s.origin, `${s.origin}.gone`);
      yield* TestClock.adjust('1 minute');
      const third = yield* base;
      return { first: heard(first), second: heard(second), third: heard(third), counts: [together, within, after, s.fetched()] };
    }).pipe(Effect.provide(TestClock.layer())),
  );
  assert.deepEqual(said.counts, [1, 1, 2, 3]);
  assert.equal(said.first.at.unfetched, undefined);
  assert.deepEqual(
    said.second.lines.map((line) => line.text),
    ['three'],
    'the second fetch is read',
  );
  assert.equal(said.second.at.fetchedAt, new Date(60_000).toISOString());
  assert.ok(said.third.at.unfetched, 'the origin gone is said');
  assert.deepEqual(
    [said.third.at.fetchedAt, said.third.at.commit],
    [said.second.at.fetchedAt, said.second.at.commit],
    'the clone answers, as of the fetch before',
  );
});

test("a run's branch, a tag and a later page ask for no fetch, and a later page stays at the first one's commit", async () => {
  const s = standing();
  const tagged = s.world.head(s.app);
  s.world.tag(s.app, 'v1', tagged);
  s.world.branch(s.app, 'wf/r-one', { 'a.txt': 'run\n' });
  s.planted('r-one', {}, ['wf/r-one']);
  const first = heard(await s.run(REPOSITORY_FILES.handler({ ...APP, match: '**', limit: '1' })));
  const fetched = s.fetched();
  assert.equal(fetched, 1);
  s.world.branch(s.app, 'main', { '0.txt': 'new\n' });
  const token = first.metadata.continue;
  assert.ok(token);
  const second = heard(await s.run(REPOSITORY_FILES.handler({ ...APP, match: '**', limit: '1', continue: token })));
  assert.deepEqual([second.at.commit, second.items.map((item) => item.path)], [first.at.commit, ['c.bin']]);
  const ofRun = heard(await s.run(REPOSITORY_SEARCH.handler({ ...APP, run: 'r-one', pattern: 'run' })));
  assert.deepEqual(ofRun.items, [{ path: 'a.txt', line: 1, text: 'run' }]);
  const ofTag = heard(await s.run(REPOSITORY_COMMITS.handler({ ...APP, ref: 'v1' })));
  assert.equal(ofTag.items[0]?.commit, tagged);
  assert.equal(s.fetched(), fetched, 'none of them fetched');
});

test('the bytes of a binary file are answered, with the address they stay at', async () => {
  const s = standing();
  const read = heard(await s.run(REPOSITORY_CONTENT.handler({ ...APP, file: 'c.bin' })));
  assert.equal(Buffer.from(read.bytes).toString(), 'a\0b');
  assert.equal(new URL(read.address, 'http://a').searchParams.get('ref'), read.at.commit);
});

test('REFUSED, each by its cause: what is no repository, no work of the factory there, no one branch, no text and no page', async () => {
  const s = standing();
  const head = s.world.head(s.app);
  s.world.branch(s.app, 'one', {});
  s.world.branch(s.app, 'two', {});
  s.planted('r-several', {}, ['one', 'two']);
  s.planted('r-none', {});
  s.planted('r-elsewhere', { repo: s.origin, workspace: s.origin }, ['one']);
  s.planted('r-other', { factory: 'forge' }, ['one']);
  const lines = (input: Parameters<typeof REPOSITORY_LINES.handler>[0]) => REPOSITORY_LINES.handler(input);
  const files = (input: Parameters<typeof REPOSITORY_FILES.handler>[0]) => REPOSITORY_FILES.handler(input);
  const a = { ...APP, file: 'a.txt' };
  const table: readonly (readonly [Parameters<typeof s.run<object, Refusal>>[0], string, string | undefined])[] = [
    [lines({ ...a, ref: 'main', run: 'r-none' }), 'Invalid', 'query.run'],
    [lines({ ...a, name: 'docs' }), 'Invalid', 'params.name'],
    [lines({ ...a, name: 'nope' }), 'NotFound', undefined],
    [lines({ ...a, run: 'r-other' }), 'NotFound', undefined],
    [lines({ ...a, run: 'r-elsewhere' }), 'Invalid', 'query.run'],
    [lines({ ...a, run: 'r-several' }), 'Invalid', 'query.run'],
    [lines({ ...a, run: 'r-none' }), 'NotFound', 'query.run'],
    [lines({ ...a, ref: 'nope' }), 'NotFound', 'query.ref'],
    [lines({ ...APP, file: 'c.bin' }), 'Invalid', 'params.file'],
    [lines({ ...APP, file: 'nope' }), 'NotFound', 'params.file'],
    [lines({ ...APP, file: '../a.txt' }), 'Invalid', 'params.file'],
    [files({ ...APP, continue: 'nope' }), 'Invalid', 'query.continue'],
    [files({ ...APP, ref: head, limit: '0' }), 'Invalid', 'query.limit'],
    [files({ ...APP, path: 'src', match: '**' }), 'Invalid', 'query.match'],
  ];
  for (const [i, [read, tag, field]] of table.entries())
    await assert.rejects(s.run(read), (err: Error & { _tag?: string; details?: { causes?: readonly { field?: string }[] } }) => {
      assert.deepEqual([err._tag, err.details?.causes?.[0]?.field], [tag, field], `row ${i}: ${err.message}`);
      return true;
    });
});
