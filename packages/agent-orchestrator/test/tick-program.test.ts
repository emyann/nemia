/**
 * The tick as an Effect program (`tickRun`, over `EngineService`): what its pass keeps of its cost — among the recent passes, in the
 * series, beside a reading of the disk it is handed. That its program answers what its plain face answers, a refusal its typed failure
 * and anything else a defect, are the tick's rows of `faces.test.ts`; what it needs and refuses is said in the type by
 * `_tickProgramTypes` below.
 * Walked through the runtime itself, `plainEngine` over an in-memory journal
 * and a harness the test signs by hand, as broken-runs.test.ts does.
 *
 * Its store is its own at `ROOT`, given as `ENV`. `WF_VERIFY_REST=1` judges in full every run a pass
 * answers from its memo, sessions enough are admitted for the one run, and no cap is set on runs.
 */
import { secretsStandIn } from './promised.ts';
import { readFeed, runRecord } from '../testing.ts';
import { FEED_ROOM } from '../src/feed/floor.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { settingsOf, type Env } from '../src/config/config.store.ts';
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { nameFor, Engine as RuntimeEngine, type Sighting } from 'agent-runtime';
import { asyncStore, type AsyncJournal, asyncOps, type AsyncRunner } from './promised.ts';
import type { Engine } from '../src/runtime-client.ts';
import { Effect } from 'effect';
import type { Effect as EffectOf } from 'effect/Effect';
import type { Refusal } from '../src/refusal/refusal.ts';
import type { EngineService as Service } from '../src/runtime-client.ts';
import type { Pass } from '../src/tick/tick.verb.ts';
import { scratch } from 'test-kit/scratch';
import { importsIn } from 'test-kit/imports';
import { plainEngine } from './promised.ts';
import { runGiven, runOver } from './placed.ts';
import { testPlace } from '../place/memory/index.ts';
import type { PlaceService } from '../src/place/place.store.ts';
import type { StoreRoot } from '../src/config/root.store.ts';
import type { StoreConfig } from '../src/config/config.store.ts';
import type { ProposalsAct } from '../src/apply/act.verb.ts';
import { startRun, runWith as runEngine } from '../src/runner.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { PHASES, passCost, recentOf } from '../src/meter/meter.ts';
import { recentPasses, recordRecentPass } from '../src/meter/passes.store.ts';
import { keepSeries, seriesRead } from '../src/series/series.store.ts';
import { DEFAULT_NAMESPACE } from '../src/factory/factory.ts';

const place = testPlace();
const stand = () => place;
const ROOT = scratch('wf-tick-program-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: '10', WF_VERIFY_REST: '1', WF_MAX_RUNS: undefined };
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);

const REPO = fs.mkdtempSync(path.join(ROOT, 'repo-'));
stand().world.repository(REPO, {});

const FOLDER = fs.mkdtempSync(path.join(ROOT, 'wf-'));
fs.writeFileSync(path.join(FOLDER, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(FOLDER, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n');

const tasks = new Map<string, Awaited<ReturnType<AsyncJournal['read']>>>();
/** When the journal says each attempt began, in milliseconds, by its session's name: a closeout counts only when made after it. */
const starts = new Map<string, number>();
const journal: AsyncJournal = {
  async append(taskId, event) {
    tasks.set(taskId, [...(tasks.get(taskId) ?? []), event]);
    if (event.kind === 'starting') starts.set(nameFor(taskId, event.attempt), Date.parse(event.at));
  },
  async read(taskId) {
    return [...(tasks.get(taskId) ?? [])];
  },
  async list() {
    return [...tasks.keys()].sort();
  },
  async feed() {
    return { entries: [], cursor: 0 };
  },
};

const sessions = new Map<string, Sighting>();
const runner: AsyncRunner = {
  async spawn(r) {
    sessions.set(r.name, { sessionId: `s-${sessions.size + 1}`, nativeId: `n-${sessions.size + 1}`, state: 'working', busy: true });
  },
  async observe() {
    return new Map(sessions);
  },
  async stop() {},
  async logs() {
    return '';
  },
};
const e = plainEngine(
  RuntimeEngine.layer({
    secrets: secretsStandIn,
    root: fs.mkdtempSync(path.join(ROOT, 'engine-')),
    journal: asyncStore(journal),
    harnesses: { claude: asyncOps(runner), codex: asyncOps(runner), check: asyncOps(runner) },
    defaultHarness: 'claude',
  }),
);
const signAll = () => {
  for (const [name, s] of sessions)
    if (s.state === 'working')
      sessions.set(name, {
        ...s,
        state: 'completed',
        busy: false,
        closeout: { payload: { outcome: 'done', summary: 'did it', artifacts: [], needs: null }, at: starts.get(name)! + 1 },
      });
};

/**
 * The tick's program says in its type what it needs and what it refuses: run without the engine, it does not typecheck, and a refusal
 * is its failure. Nothing calls this: the typecheck reads its lines, and an `@ts-expect-error` over code that stops erring is the
 * failure.
 */
function _tickProgramTypes(e: Engine) {
  void (tickRun() satisfies EffectOf<Pass, Refusal, Service | PlaceService | StoreRoot | StoreConfig | ProposalsAct>);
  // @ts-expect-error -- every tick acts on proposals: a pass composed without the proposals pass (`ProposalsAct`) does not compile
  void (tickRun() satisfies EffectOf<Pass, Refusal, Service | PlaceService | StoreRoot>);
  // @ts-expect-error -- a refusal is its failure, so it is not an Effect that cannot fail
  void (tickRun() satisfies EffectOf<Pass, never, Service | PlaceService | StoreRoot | StoreConfig | ProposalsAct>);
  // @ts-expect-error -- tickRun requires EngineService, and runPromise takes no requirement
  void Effect.runPromise(tickRun());
  // @ts-expect-error -- a program that asks the place is given none: the engine alone does not give it
  void runEngine(e, tickRun());
}

test('a pass whose series cannot be written keeps its own cost and says so: the series are lost, never the pass; the quota read rides on it', async () => {
  const old = new Date(Date.now() - 3_600_000).toISOString();
  Effect.runSync(
    recordRecentPass(
      ROOT,
      recentOf(
        passCost({
          at: old,
          ms: 5,
          phases: Object.fromEntries(PHASES.map((p) => [p, { ms: 0, calls: 0, bytes: 0, reads: 0, spawned: 0 }])) as never,
          harnesses: {},
          records: 0,
          overheadMs: 0,
          runs: 0,
          tasks: 0,
          queued: 0,
          admitted: 0,
          waitMs: 0,
          load: 0,
        }),
      ),
    ),
  );
  fs.rmSync(path.join(ROOT, 'metrics'), { recursive: true, force: true });
  fs.writeFileSync(path.join(ROOT, 'metrics'), 'not a folder');
  const saidSpy = vi.spyOn(process.stderr, 'write');
  const pass = await runWith(e, tickRun({ repo: ROOT, quota: () => ({ h: { w: 12 } }) }));
  const written = saidSpy.mock.calls.flatMap(([text]) => [String(text)]);
  const said = () => written;
  vi.restoreAllMocks();
  fs.rmSync(path.join(ROOT, 'metrics'), { force: true });
  assert.ok(pass.cost, 'the pass answered with its cost');
  assert.ok(
    said().some((x) => x.startsWith('nemia: the series were not kept on this pass: ')),
    said().join(''),
  );
  const last = Effect.runSync(recentPasses(ROOT)).at(-1)!;
  assert.deepEqual([last.at, last.quota], [pass.cost.at, { h: { w: 12 } }]);
});

test('a pass handed a reading of the disk keeps it as it is and measures nothing: no phase of its own, no store of the disk imported', async () => {
  const reading = {
    at: '2026-10-12T06:00:00.000Z',
    free: 700,
    size: 1000,
    entries: [
      { part: 'runs' as const, factory: 'nemia', bytes: 40, unread: 0 },
      { part: 'engine' as const, unread: 2 },
    ],
  };
  const pass = await runWith(e, tickRun({ repo: ROOT, disk: () => reading }));
  const kept = Effect.runSync(recentPasses(ROOT)).at(-1)!;
  assert.deepEqual([kept.at, kept.disk], [pass.cost!.at, reading], 'read back off the store, typed');
  assert.deepEqual(Object.keys(kept.phases), [...PHASES], 'the pass has the phases it had');
  assert.deepEqual(
    PHASES.filter((phase) => /disk/.test(phase)),
    [],
  );
  await runWith(e, tickRun({ repo: ROOT, disk: () => undefined }));
  assert.equal('disk' in Effect.runSync(recentPasses(ROOT)).at(-1)!, false, 'a pass handed no reading keeps none');
  const imports = importsIn(fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'tick', 'tick.verb.ts'), 'utf8'));
  assert.ok(
    imports.some((i) => i.spec === '../meter/meter.verb.ts'),
    'the imports are read',
  );
  assert.deepEqual(
    imports.filter((i) => /^\.\.\/(?:disk|prune)\//.test(i.spec) && !i.typeOnly).map((i) => i.spec),
    [],
    'REFUSED: the pass importing the walk or the sweep',
  );
});

test('a pass on a feed past its room drops its oldest lines and keeps the newest', async () => {
  const line = JSON.stringify({ at: '2026-10-12T06:00:00.000Z', daemon: 1, word: 'daemon started' });
  const end = 40_000;
  for (const id of [1, end - FEED_ROOM.lines, end])
    await Effect.runPromise(
      Effect.flatMap(keyspaceAt(keyspaceFile(ROOT)), (ks) =>
        ks.within((tx) => tx.rows.run('INSERT OR REPLACE INTO feed (id, line) VALUES (?, ?)', [id, line])),
      ),
    );
  await runWith(e, tickRun({ repo: ROOT }));
  assert.deepEqual(readFeed(ROOT).ids.slice(0, 1), [end], 'the lines up to the floor are gone, the newest there');
});

test('a check filed by a pass is kept with its labels among the recent passes, and in the series as check.load', async () => {
  const folder = fs.mkdtempSync(path.join(ROOT, 'checked-'));
  fs.writeFileSync(path.join(folder, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(folder, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\ncheck: node -e 0\n---\nwork it\n');
  const run = await runPlaced(startRun({ brief: 'a checked run', repo: REPO, workflowDir: folder }));
  const before = Effect.runSync(recentPasses(ROOT)).length;
  for (let k = 0; k < 8 && !runRecord(ROOT, run.id).steps.work?.check; k++) {
    await runWith(e, tickRun({ repo: ROOT }));
    signAll();
  }
  assert.ok(runRecord(ROOT, run.id).steps.work?.check, 'the pass filed the check');
  const labels = { factory: DEFAULT_NAMESPACE, workflow: path.basename(runRecord(ROOT, run.id).workflowDir), step: 'work', agent: '' };
  const kept = Effect.runSync(recentPasses(ROOT)).slice(before);
  assert.deepEqual(
    kept.flatMap((p) => p.checks ?? []),
    [labels],
    'the pass that filed it carries its labels',
  );
  const later = Date.now() + 120_000;
  keepSeries(ROOT, Effect.runSync(recentPasses(ROOT)), settingsOf(ENV), later);
  assert.deepEqual(
    seriesRead(ROOT, '24h', undefined, later)
      .series.filter((x) => x.s === 'check.load')
      .map((x) => x.l),
    [labels],
  );
});
