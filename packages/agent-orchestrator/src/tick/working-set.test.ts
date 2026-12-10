/**
 * What the working set holds of runs, and what a step over some of them does (`tickStep`, `reconciled` in reconcile.verb.ts): a run a
 * write names is read from the store as it is and judged afresh, and no other is; each thing that moves a run — its record written again,
 * a cancelled or pruned marker, a hold, an ask for a retry, an approval at a gate, an acceptance, an ask moved, an unread file in the asks,
 * a result branch moved — is read by the reconcile of that run, with its stamp moved; a run forgotten leaves the set and the feed says
 * nothing while nothing moves; a feed that cannot be read names every open run. And the refusals of `WF_VERIFY_REST`: a judgement the
 * informer made off the pass's read that a fresh one does not repeat, a stamp index holding a stamp the keyspace does not, and an open
 * mark missing for a run not finished. Each row on a small store of its own, made for it and emptied by the next.
 *
 * Walked through the runtime itself, `plainEngine` over its own journal on disk, and a harness the test signs by hand, which takes what
 * it is said and lets a session go. On one test place for the file. A file of its own, since a step reads the store at `ROOT`, given as
 * `ENV`.
 */
import { secretsStandIn } from '../../test/promised.ts';
import {
  emptyRuns,
  listRuns,
  plantAsk,
  plantRecord,
  recordText,
  runKey,
  runRecord,
  markCancelled,
  plantMarker,
  dropMarker,
  acceptKey,
  approvalKey,
} from '../../testing.ts';
import type { Env } from '../config/config.store.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, SynchronizedRef, Tracer } from 'effect';
import { Engine, Journal, type Sighting } from 'agent-runtime';
import { asyncOps, plainEngine, type AsyncRunner } from '../../test/promised.ts';
import type { Run } from '../run.ts';
import { scratch } from 'test-kit/scratch';
import { runGiven, runOver } from '../../test/placed.ts';
import { testPlace } from '../../place/memory/index.ts';
import { placeOver, unreadBy } from '../../test/place-over.ts';
import { approveRun, forgetRun, isRepositoryRun, retryRun, startRun } from '../runner.ts';
import { runsDir } from '../record/record.store.ts';
import { tickRun, tickStep } from './tick.verb.ts';
import { freshWorkingSet, sweptWorkingSet } from './working-set.verb.ts';
import { feedFile } from '../feed/feed.store.ts';
import { runWith as runEngine, EngineService } from '../runtime-client.ts';
import { PlaceService } from '../place/place.store.ts';
import { meteredPlace } from '../place/builtin.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import { informedJudgements, Informer, informerMemo, informerReadNow, type InformerMemo } from '../rest/informer.verb.ts';
import { judgementsOf, sameJudgement } from '../summary/judgement.verb.ts';
import { StampIndex } from '../runs/stamps.store.ts';
import { NOTHING_READ, standingReader } from '../standing/standing.verb.ts';
import { markedKeyspace } from '../runs/records.store.ts';
import { remove } from '../runs/marks.store.ts';
import { openKey } from '../runs/run-keys.ts';

const ROOT = scratch('wf-rest-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: '10000', WF_MAX_RUNS: undefined };
const made = testPlace();
/** The file's test place, each question of it counted as the pass's `place` phase, as the shipped place counts its own. */
const place = { ...made, place: meteredPlace(made.place), layer: PlaceService.layer(meteredPlace(made.place)) };
const stand = () => place;
const world = () => stand().world;
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);

/** A repository with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  world().repository(repo, {});
  return repo;
};

/**
 * A workflow folder of the steps given, each `after` the one before it, on codex: a job that is not held open, so it settles as it signs.
 */
const folder = (...steps: string[]) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  steps.forEach((name, k) =>
    fs.writeFileSync(
      path.join(dir, `${name}.md`),
      `---\nplace: git\nharness: codex\n${k ? `after: ${steps[k - 1]}\n` : ''}---\n${name} it\n`,
    ),
  );
  return dir;
};

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const BLOCKED = { outcome: 'blocked', summary: 'two flags could be meant', artifacts: [], needs: 'which flag?' };

/**
 * The runtime over its own journal on disk, with a harness whose sessions work until `signAll` ends them, take what they are said, and
 * are let go by being forgotten. `signAll` signs every session at work but those of the runs `keep` names, which stay in flight, with
 * `closeout`, or `SIGNED` where it names none, stamped a millisecond after the journal says its attempt began. `on` makes another engine
 * over a runtime store at `root` with the same harness, as a restarted daemon makes one; `journal` writes to this one's journal as the
 * runtime would; `holdObserve` makes the next observe wait until it is let go.
 */
const engine = () => {
  const root = fs.mkdtempSync(path.join(ROOT, 'engine-'));
  const sessions = new Map<string, Sighting>();
  let n = 0;
  let holding: { entered: () => void; gate: Promise<void> } | undefined;
  const runner: AsyncRunner = {
    async spawn(r) {
      n++;
      sessions.set(r.name, { sessionId: `s-${n}`, nativeId: `native-${n}`, state: 'working', busy: true });
    },
    async observe() {
      const held = holding;
      holding = undefined;
      if (held) {
        held.entered();
        await held.gate;
      }
      return new Map(sessions);
    },
    async stop(id) {
      for (const [name, s] of sessions) if (s.sessionId === id) sessions.set(name, { ...s, state: 'canceled', busy: false });
    },
    async logs() {
      return '';
    },
    async say() {},
  };
  const release = (s: Sighting) =>
    Effect.sync(() => {
      for (const [name, listed] of sessions) if (listed.sessionId === s.sessionId) sessions.delete(name);
    });
  const ops = { ...asyncOps(runner), release };
  const harnesses = { claude: ops, codex: ops, check: ops };
  const on = (at: string) => plainEngine(Engine.layer({ secrets: secretsStandIn, root: at, harnesses, defaultHarness: 'claude' }));
  const e = on(root);
  const begun = async (name: string) => {
    const [, task, attempt] = /^ae\/(.+)\/(\d+)$/.exec(name)!;
    const { state } = await Effect.runPromise(e.view(task));
    return Date.parse(state.attempts.find((a) => a.n === Number(attempt))?.startedAt ?? '');
  };
  const signAll = async (keep: readonly Run[] = [], closeout: (name: string) => object | undefined = () => undefined) => {
    for (const [name, s] of sessions) {
      if (s.state !== 'working' || keep.some((r) => name.startsWith(`ae/${r.id}-`))) continue;
      sessions.set(name, {
        ...s,
        state: 'completed',
        busy: false,
        closeout: { payload: closeout(name) ?? SIGNED, at: (await begun(name)) + 1 },
      });
    }
  };
  const holdObserve = () => {
    let entered = () => {};
    const waiting = new Promise<void>((r) => (entered = r));
    let go = () => {};
    holding = { entered, gate: new Promise<void>((r) => (go = r)) };
    return { waiting, go };
  };
  return { e, root, on, journal: Journal.filesOps(root), sessions, signAll, holdObserve };
};

/** A `pruned` marker, as `nemia prune` writes it. */
const pruned = (run: Run) => plantMarker(ROOT, run.id, 'pruned', `${JSON.stringify({ at: new Date().toISOString(), worktrees: [] })}\n`);

const REPO = aRepo();
const ONE = folder('work');
const TWO = folder('plan', 'work');

/**
 * A store of runs and the steps over it: a fresh engine and working set, the store's runs emptied first, so a store is the one its test
 * made. `pass` is the step the daemon makes over every open run, every open mark verified (`WF_VERIFY_REST`); `step` is a step over the
 * runs it names alone, which a write would have named; `finish` passes until every run but those in flight has finished and the
 * working set holds it at rest. The working set has the hub of the sweeps a daemon runs beside the step (`sweeping`), so a finished run is
 * owed its stats and stays, judged and at rest, for the tests that read what the set holds of it; with `sweeping` false nothing is owed
 * of a finished run and it leaves at once.
 * @param sweeping Whether the working set is a daemon's, whose sweeps a finished run waits on before it leaves.
 */
const storeOf = (sweeping = true) => {
  fs.rmSync(runsDir(ROOT), { recursive: true, force: true });
  emptyRuns(ROOT);
  fs.mkdirSync(runsDir(ROOT), { recursive: true });
  const h = engine();
  const ws = sweeping ? sweptWorkingSet() : freshWorkingSet();
  const inFlight: Run[] = [];
  const pass = () => runWith(h.e, tickRun({ repo: ROOT, workingSet: ws, verifyRest: true }));
  const step = (ids: readonly string[], verifyRest = true) =>
    runWith(h.e, tickStep({ repo: ROOT, workingSet: ws, verifyRest }, { ids, engine: false, store: false }));
  const resting = () => listRuns(ROOT).filter((r) => !inFlight.some((f) => f.id === r.id));
  const finish = async (blocking: readonly string[] = []) => {
    for (let k = 0; k < 12; k++) {
      await pass();
      await h.signAll(inFlight, (name) => (blocking.some((id) => name.startsWith(`ae/${id}-`)) ? BLOCKED : undefined));
      await pass();
      if (resting().every((r) => ws.advanced.get(r.id)?.feed.atRest === true)) return;
    }
    assert.fail('the store did not come to rest in twelve passes');
  };
  const started = async (n: number, workflowDir = ONE, repo = REPO, isolate = false) => {
    const runs: Run[] = [];
    for (let k = 0; k < n; k++) runs.push(await runPlaced(startRun({ brief: `run ${k}`, repo, workflowDir, isolate })));
    return runs;
  };
  const answered = async (id: string) => (await pass()).runs.find((a) => a.run.id === id)!;
  return { h, ws, inFlight, pass, step, finish, started, answered, resting };
};

/** A small store: `inFlight` runs at work, `inPlace` finished runs worked in place, `isolated` in worktrees of one repository. */
const small = async (given: { inFlight?: number; inPlace?: number; isolated?: number } = {}) => {
  const s = storeOf();
  s.inFlight.push(...(await s.started(given.inFlight ?? 0)));
  await s.started(given.inPlace ?? 2);
  if (given.isolated) await s.started(given.isolated, TWO, aRepo(), true);
  await s.finish();
  return s;
};

/** The names of `spans`, sorted: what a step traced, whatever order its fibers ended in. */
const namesOf = (spans: readonly Tracer.NativeSpan[]) => spans.map((s) => s.name).sort() satisfies string[];

/** The ids of the runs finished and at rest in `s`'s working set. */
const restingIds = (s: Awaited<ReturnType<typeof small>>) => s.resting().map((r) => r.id);

describe('a step over some runs reads and judges those runs, and no other', () => {
  test('a step over one run reconciles that run alone and leaves what the set holds of the others', async () => {
    const s = await small({ inPlace: 3 });
    const [one, other] = restingIds(s);
    assert.ok(one && other);
    const held = s.ws.advanced.get(other);
    assert.ok(held, 'the set holds the other run');
    const { pass } = await s.step([one]);
    assert.deepEqual(
      pass.runs.map((a) => a.run.id),
      [one],
      'only the run named is judged and reported',
    );
    assert.equal(s.ws.advanced.get(other), held, 'what the set holds of the other is the very judgement it held');
  });

  test('a run whose record is written again, word for word, is read again with its stamp moved', async () => {
    const s = await small();
    const [run] = restingIds(s);
    assert.ok(run);
    const was = s.ws.stamps.get(run);
    plantRecord(ROOT, runKey(run), recordText(ROOT, runKey(run)) ?? '');
    await s.step([run]);
    assert.notEqual(s.ws.stamps.get(run), was, 'the stamp the run was read at is the one after the write');
  });

  test("a person's cancelled marker beside the record, and the step that reads it says so", async () => {
    const s = await small();
    const [run] = restingIds(s);
    assert.ok(run);
    markCancelled(ROOT, run);
    const { pass } = await s.step([run]);
    assert.equal(pass.runs.find((a) => a.run.id === run)?.status, 'cancelled');
  });

  test("a person's pruned marker beside the record, and the step that reads it says so", async () => {
    const s = await small();
    const [id] = restingIds(s);
    assert.ok(id);
    pruned(runRecord(ROOT, id));
    const { pass } = await s.step([id]);
    assert.ok(pass.runs.find((a) => a.run.id === id)?.run.pruned, 'the run reads as pruned');
  });

  test("a hold, for as long as it holds: what it waits on is another run's status, which wakes it, and the clock moves it not at all", async () => {
    const s = await small({ inFlight: 1 });
    const [id] = restingIds(s);
    const [flying] = s.inFlight;
    assert.ok(id && flying);
    plantMarker(ROOT, id, 'hold', `${JSON.stringify({ at: new Date().toISOString(), until: [flying.id] })}\n`);
    const held = await s.step([id]);
    assert.ok(held.waiters.includes(id), 'held on a run still at work, it is reconciled when a run’s status changes');
    assert.deepEqual(held.wakes.get(id), [], 'and no instant of the clock lifts it');
    dropMarker(ROOT, id, 'hold');
    const lifted = await s.step([id]);
    assert.equal(lifted.waiters.includes(id), false, 'the hold lifted, no run’s status brings it back');
  });

  test('an ask for a retry, and the try it asks for filed', async () => {
    const s = storeOf();
    const [run] = await s.started(1);
    assert.ok(run);
    await s.finish([run.id]);
    assert.equal((await s.answered(run.id)).status, 'waiting', 'its step signed blocked');
    await runWith(s.h.e, retryRun(run.id, 'work', { mode: 'fresh' }));
    await s.step([run.id]);
    await s.finish();
    assert.equal(runRecord(ROOT, run.id).steps.work.taskId, `${run.id}-work-try2`, 'on its second try');
  });

  test('an approval at a gate, a record in the asks, and the step it lets go filed', async () => {
    const s = await small();
    const gated = await runPlaced(startRun({ brief: 'gated', repo: REPO, workflowDir: TWO, isolate: false, gates: ['plan'] }));
    for (let k = 0; k < 8 && s.ws.advanced.get(gated.id)?.feed.atRest !== true; k++) {
      await s.pass();
      await s.h.signAll();
    }
    assert.equal(runRecord(ROOT, gated.id).steps.work?.taskId ?? null, null, 'work waits on the gate');
    await runWith(s.h.e, approveRun(gated.id, 'plan'));
    assert.ok(recordText(ROOT, approvalKey(gated.id, 'plan', 1)) !== undefined, 'the approval is a record in the asks');
    await s.step([gated.id]);
    assert.ok(runRecord(ROOT, gated.id).steps.work?.taskId, 'and work filed on it by the step that read it');
  });

  test('an acceptance, an ask moved into done/ and a file in the asks no reader reads each move the run stamp', async () => {
    const s = await small();
    const [id] = restingIds(s);
    assert.ok(id);
    const stampOf = () => s.ws.stamps.get(id);
    const was = stampOf();
    plantRecord(
      ROOT,
      acceptKey(id, 'work', 1),
      JSON.stringify({ step: 'work', try: 1, at: new Date().toISOString(), message: 'good enough' }),
    );
    await s.step([id]);
    const accepted = stampOf();
    assert.notEqual(accepted, was, 'an acceptance is stamped');
    plantAsk(ROOT, id, 'done/retry-work-9', '{}\n');
    await s.step([id]);
    const moved = stampOf();
    assert.notEqual(moved, accepted, 'an ask moved into done/ is stamped');
    plantAsk(ROOT, id, 'later', 'nothing any reader reads\n');
    await s.step([id]);
    assert.notEqual(stampOf(), moved, 'the stamp reads the asks, not only the record');
  });

  test('a run whose result branch moved is read afresh, its tip written; one deleted and the base branch moved change no tip', async () => {
    const s = await small({ isolated: 2 });
    const run = s
      .resting()
      .filter(isRepositoryRun)
      .find((r) => r.isolate);
    assert.ok(run);
    const [branch, tip] = Object.entries(runRecord(ROOT, run.id).tips ?? {})[0] ?? [];
    assert.ok(branch && tip, 'the run has a tip on its record');
    const moved = world().branch(run.repo, branch, {});
    await s.pass();
    assert.equal(runRecord(ROOT, run.id).tips![branch], moved, 'the tip the step saw is on the record');
    world().commit(run.repo, 'later on the base branch');
    await s.pass();
    assert.equal(runRecord(ROOT, run.id).tips![branch], moved, 'the base branch is none of the key');
  });

  test('a repository whose standing is unread keeps the tips its runs hold', async () => {
    const s = await small({ isolated: 2 });
    const run = s
      .resting()
      .filter(isRepositoryRun)
      .find((r) => r.isolate);
    assert.ok(run);
    const [branch, tip] = Object.entries(runRecord(ROOT, run.id).tips ?? {})[0] ?? [];
    assert.ok(branch && tip, 'the run has a tip on its record');
    world().branch(run.repo, branch, {});
    const unread = PlaceService.layer(
      placeOver(stand().place, {
        standing: (request) =>
          path.resolve(request.repo) === path.resolve(run.repo)
            ? unreadBy('standing', 'the standing broke')
            : stand().place.askNow('standing', request),
      }),
    );
    await runWith(s.h.e, tickRun({ repo: ROOT, workingSet: s.ws, verifyRest: true }).pipe(Effect.provide(unread)));
    assert.equal(runRecord(ROOT, run.id).tips![branch], tip, 'the tip the record holds is kept: the step read no head');
  });
});

describe('a finished run leaves the working set once nothing more is owed, and a write that names it brings it back', () => {
  test('its stats tried, it leaves with its open mark closed; a write of its marker opens the mark again', async () => {
    const s = await small({ inPlace: 1 });
    const [id] = restingIds(s);
    assert.ok(id);
    const opened = () =>
      runWith(
        s.h.e,
        Effect.flatMap(RunDoor, (d) => d.runs.opened()),
      );
    assert.ok((await opened()).includes(id), 'a run at rest still holds its mark while its stats are untried');
    assert.ok(s.ws.runs.has(id));
    s.ws.statsTried.set(id, s.ws.stamps.get(id) ?? '');
    await s.pass();
    assert.equal(s.ws.runs.has(id), false, 'nothing more is owed, so it leaves the set');
    assert.equal((await opened()).includes(id), false, 'and its mark is closed');
    plantMarker(ROOT, id, 'refresh', '{}');
    assert.ok((await opened()).includes(id), 'a write that names it opens its mark again');
  });
});

describe('where nothing sweeps, a finished run is owed no stats and no worktree', () => {
  test('it leaves the working set at the pass that finds it finished, with its open mark closed', async () => {
    const s = storeOf(false);
    const [run] = await s.started(1);
    assert.ok(run);
    for (let k = 0; k < 12; k++) {
      await s.pass();
      await s.h.signAll([]);
      if (!s.ws.runs.has(run.id)) break;
    }
    assert.equal(s.ws.runs.has(run.id), false, 'a finished run owed nothing is not held');
    assert.equal(
      (
        await runWith(
          s.h.e,
          Effect.flatMap(RunDoor, (d) => d.runs.opened()),
        )
      ).includes(run.id),
      false,
      'and its mark is closed',
    );
  });
});

describe('a run forgotten leaves the working set, and a quiet store says nothing', () => {
  test('a run forgotten is dropped by the step that names it, and steps over runs at rest write nothing to the feed', async () => {
    const s = await small();
    const [run] = restingIds(s);
    assert.ok(run);
    await s.pass();
    const size = fs.statSync(feedFile(ROOT)).size;
    await s.pass();
    await s.pass();
    assert.equal(fs.statSync(feedFile(ROOT)).size, size, 'nothing moved, nothing said');
    await runWith(s.h.e, forgetRun(run));
    await s.step([run]);
    assert.equal(s.ws.runs.has(run), false, 'gone from the set with its record');
    assert.equal(s.ws.advanced.has(run), false);
  });

  test('a feed that cannot be read names every open run, and the next step reads the feed from its end', async () => {
    const s = await small();
    assert.notEqual(s.ws.cursor, undefined, 'the set knows where on the feed it read to');
    const unread = { ...s.h.e, feed: () => Effect.fail(new Error('the journal cannot be read') as never) };
    const stepped = await runWith(unread, tickRun({ repo: ROOT, workingSet: s.ws, verifyRest: true }));
    assert.deepEqual(
      stepped.runs.map((a) => a.run.id),
      listRuns(ROOT).map((r) => r.id),
      'every run judged, in the store order',
    );
    assert.equal(s.ws.cursor, undefined, 'and its place on the feed forgotten');
    await s.pass();
    assert.notEqual(s.ws.cursor, undefined, 'the next step reads the feed from its end');
  });

  test("a run's stamp moves with any record of its markers, said words included, and not with its own directory", async () => {
    const s = await small();
    const [id] = restingIds(s);
    assert.ok(id);
    const stamp = () =>
      runWith(
        s.h.e,
        Effect.flatMap(RunDoor, (d) => d.runs.stamp(RunId.read(id))),
      );
    const was = await stamp();
    assert.ok(was?.includes('record='), 'the record is stamped');
    fs.mkdirSync(path.join(runsDir(ROOT), id, 'inputs'), { recursive: true });
    fs.writeFileSync(path.join(runsDir(ROOT), id, 'inputs', 'brief.md'), 'what the run was given\n');
    assert.equal(await stamp(), was, 'its directory — its files and inputs — is no input of a step');
    plantMarker(ROOT, id, 'refresh', '{}');
    const marked = await stamp();
    assert.notEqual(marked, was, 'a marker of the run is stamped');
  });
});

/** A step as the daemon makes it, with `informer` given and every span it traces named. */
const informedPass = async (s: Awaited<ReturnType<typeof small>>, informer: InformerMemo, verifyRest = false, on = s.h.e) => {
  const spans: Tracer.NativeSpan[] = [];
  const tracer = Tracer.make({
    span(options) {
      const span = new Tracer.NativeSpan(options);
      spans.push(span);
      return span;
    },
  });
  const stepped = await runPlaced(
    tickRun({ repo: ROOT, workingSet: s.ws, verifyRest }).pipe(
      Effect.provide(EngineService.layer(on)),
      Effect.provideService(Informer, informer),
      Effect.withTracer(tracer),
    ),
  );
  return { cost: stepped.cost!, names: namesOf(spans) };
};

describe("a warm step with the api's informer judges a run once, and a run at rest not at all", () => {
  const count = (names: readonly string[], name: string) => names.filter((n) => n === name).length;

  test('a second step with nothing written judges none of the runs at rest', async () => {
    const s = await small({ inPlace: 3 });
    const informer = informerMemo();
    const first = await informedPass(s, informer);
    assert.ok(count(first.names, 'judge') >= 3, 'the first step judges each run once');
    const hits = informer.hits;
    const second = await informedPass(s, informer);
    assert.equal(count(second.names, 'judge'), 0);
    assert.equal(count(second.names, 'judgementOfRead'), 0);
    assert.equal(count(second.names, 'judgementsOf'), 0);
    assert.equal(informer.hits - hits, 3);
  });

  test('a run in flight that files nothing on the step is judged once, off the views the step read, and never listed again', async () => {
    const s = await small({ inFlight: 1, inPlace: 1 });
    const informer = informerMemo();
    await informedPass(s, informer);
    const second = await informedPass(s, informer);
    assert.equal(count(second.names, 'judge'), 1);
    assert.equal(count(second.names, 'judgementOfRead'), 1);
    assert.equal(count(second.names, 'judgementsOf'), 0);
    const [flying] = s.inFlight;
    assert.ok(flying);
    assert.ok(informer.runs.has(flying.id), 'the informer holds the judgement the step made');
  });

  test('under verify the judgement made off the step read is judged afresh and the two agree', async () => {
    const s = await small({ inFlight: 1, inPlace: 1 });
    const informer = informerMemo();
    await informedPass(s, informer, true);
    const second = await informedPass(s, informer, true);
    assert.ok(count(second.names, 'judgementOfRead') >= 1);
    assert.ok(count(second.names, 'judgementsOf') >= 1);
  });
});

describe("a run's judgement made off the step's own read is the one a fresh judgement makes, or the step is refused", () => {
  const taskOf = (run: Run) =>
    Object.values(listRuns(ROOT).find((r) => r.id === run.id)?.steps ?? {}).flatMap((r) => (r.taskId ? [r.taskId] : []));

  test('a run that files on the step is judged by the informer afterwards, and its entry reads the task it filed', async () => {
    const s = storeOf();
    const [run] = await s.started(1, TWO);
    assert.ok(run);
    const informer = informerMemo();
    await informedPass(s, informer);
    const filed = taskOf(run);
    assert.ok(filed.length > 0, 'the step filed a task');
    const held = informer.runs.get(run.id)?.value;
    assert.ok(held, 'the informer holds the run');
    for (const id of filed) assert.ok(held.views.has(id), 'its judgement reads the task the step filed');
  });

  test('a cancelled run with a task at work is judged on the step that stops it, off the view after the stop, under verify', async () => {
    const s = await small({ inFlight: 1, inPlace: 1 });
    const informer = informerMemo();
    await informedPass(s, informer, true);
    const [flying] = s.inFlight;
    assert.ok(flying);
    markCancelled(ROOT, flying.id);
    await informedPass(s, informer, true);
    const held = informer.runs.get(flying.id)?.value;
    assert.ok(held, 'the informer holds the run');
    for (const id of taskOf(flying)) assert.equal(held.views.get(id)?.state.stopRequested, true, 'the task shows the stop asked');
  });

  const readAndJudge = (s: Awaited<ReturnType<typeof small>>, made: 'planted' | 'same', index?: SynchronizedRef.SynchronizedRef<any>) => {
    const run = listRuns(ROOT)[0];
    assert.ok(run);
    const e = s.h.e;
    const git = standingReader(NOTHING_READ);
    const program = Effect.gen(function* () {
      const read = yield* informerReadNow(e, informerMemo(), true, git, sameJudgement);
      const own = (r: Run) =>
        Effect.map(judgementsOf(e, ROOT, [r], git), (listed) => {
          const one = listed.runs.get(r.id);
          return one && 'judgement' in one && made === 'planted' ? { judgement: { ...one.judgement, names: ['planted'] } } : one;
        });
      return yield* informedJudgements(e, ROOT, [run], read, git, undefined, own);
    });
    return { run, done: runWith(e, index ? program.pipe(Effect.provideService(StampIndex, index)) : program) };
  };

  test('REFUSED: a judgement made off the step read that a fresh one does not repeat throws under verify, naming the run', async () => {
    const s = await small({ inPlace: 1 });
    const same = readAndJudge(s, 'same');
    assert.equal((await same.done).runs.size, 1, 'a judgement that agrees is let through');
    const planted = readAndJudge(s, 'planted');
    await assert.rejects(planted.done, (err: Error) => err.message.includes(planted.run.id));
  });

  test('REFUSED: a stamp index that holds a stamp the keyspace does not throws under verify, naming the run', async () => {
    const s = await small({ inPlace: 1 });
    const index = await Effect.runPromise(SynchronizedRef.make<any>(undefined));
    await readAndJudge(s, 'same', index).done;
    await Effect.runPromise(
      SynchronizedRef.update(index, (state) => ({
        ...state,
        stamps: new Map([...state.stamps].map(([id, stamp]) => [id, `${stamp};x=0`])),
      })),
    );
    const run = listRuns(ROOT)[0];
    assert.ok(run);
    await assert.rejects(readAndJudge(s, 'same', index).done, (err: Error) => err.message.includes(run.id));
  });
});

describe('the open marks and the records agree, or the step is refused under verify', () => {
  test('REFUSED: an unfinished run whose open mark is gone throws under verify, naming the run', async () => {
    const s = await small({ inFlight: 1, inPlace: 1 });
    const [flying] = s.inFlight;
    assert.ok(flying);
    const ks = await Effect.runPromise(markedKeyspace(ROOT));
    await Effect.runPromise(ks.write(openKey(flying.id), remove));
    await assert.rejects(s.pass(), (err: Error) => err.message.includes(flying.id) && /open marks/.test(err.message));
  });

  test('what a step holds of a run at work carries the clauses that hold it out of rest, and a run at rest carries none', async () => {
    const s = await small({ inFlight: 1, inPlace: 1 });
    const flying = s.inFlight[0];
    assert.ok(flying);
    const held = await s.answered(flying.id);
    assert.ok(held.blockers && held.blockers.length > 0, 'a run still at work is judged in full, for a reason');
    const [rest] = restingIds(s);
    assert.ok(rest);
    assert.equal((await s.answered(rest)).blockers, undefined);
  });
});
