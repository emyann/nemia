/**
 * What the daemon's read memos keep of finished runs: the tick's rest memo, the informer (read through the RunList) and the stats memo.
 * Each finished run's record carries a frozen workflow of large step bodies and its tasks are filed with large briefs; what the memos keep
 * of it must be a few KB, not the size of its record, so the resting heap does not grow with the runs that have finished. Measured the
 * way the runtime's `brief-memory.test.ts` measures: what stays in the heap while the memos are held, less what stays once they are
 * emptied, at two sizes of store.
 *
 * Walked through the runtime itself, `plainEngine` over its own journal on disk and a harness the test signs by hand.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Effect } from 'effect';
import { Engine, type Sighting } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { emptyRuns, listRuns } from '../testing.ts';
import { asyncOps, plainEngine, type AsyncRunner } from './promised.ts';
import { runGiven, runOver } from './placed.ts';
import { testPlace } from '../place/memory/index.ts';
import type { Env } from '../src/config/config.store.ts';
import { runWith as runEngine } from '../src/runtime-client.ts';
import { runsDir } from '../src/record/record.store.ts';
import { startRun } from '../src/runner.ts';
import { freshRestMemo, tickRun } from '../src/tick/tick.verb.ts';
import { informerMemo, Informer } from '../src/rest/informer.verb.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { freshStatsMemo, statsRun } from '../src/stats/stats.verb.ts';
import { StoreRoot } from '../src/config/root.store.ts';

v8.setFlagsFromString('--expose-gc');
const collect = () => {
  const gc = vm.runInNewContext('gc') satisfies () => void;
  gc();
  gc();
  return v8.getHeapStatistics().used_heap_size;
};

const ROOT = scratch('wf-memo-memory-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: '10000', WF_MAX_RUNS: undefined };
const made = testPlace();
const runWith = runOver(runEngine, () => made.layer, ENV);
const runPlaced = runGiven(() => made.layer, ENV);

const BODY = 'w'.repeat(64_000);
const STEPS = ['plan', 'work', 'review'];
const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

const folder = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  STEPS.forEach((name, k) =>
    fs.writeFileSync(
      path.join(dir, `${name}.md`),
      `---\nplace: git\nharness: codex\n${k ? `after: ${STEPS[k - 1]}\n` : ''}---\n${name} ${BODY}\n`,
    ),
  );
  return dir;
};

const engine = () => {
  const root = fs.mkdtempSync(path.join(ROOT, 'engine-'));
  const sessions = new Map<string, Sighting>();
  let n = 0;
  const runner: AsyncRunner = {
    async spawn(r) {
      n++;
      sessions.set(r.name, { sessionId: `s-${n}`, nativeId: `native-${n}`, state: 'working', busy: true });
    },
    async observe() {
      return new Map(sessions);
    },
    async stop() {},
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
  const e = plainEngine(Engine.layer({ root, harnesses: { claude: ops, codex: ops, check: ops }, defaultHarness: 'claude' }));
  const signAll = async () => {
    for (const [name, s] of sessions) {
      if (s.state !== 'working') continue;
      const [, task, attempt] = /^ae\/(.+)\/(\d+)$/.exec(name)!;
      const { state } = await Effect.runPromise(e.view(task));
      const began = Date.parse(state.attempts.find((a) => a.n === Number(attempt))?.startedAt ?? '');
      sessions.set(name, { ...s, state: 'completed', busy: false, closeout: { payload: SIGNED, at: began + 1 } });
    }
  };
  return { e, signAll };
};

/** A store of `runs` finished runs read through the three memos: the engine, the memos, and a pass and the reads that fill them. */
const built = async (runs: number) => {
  fs.rmSync(runsDir(ROOT), { recursive: true, force: true });
  emptyRuns(ROOT);
  fs.mkdirSync(runsDir(ROOT), { recursive: true });
  const dir = folder();
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  made.world.repository(repo, {});
  const h = engine();
  const rest = freshRestMemo();
  const informer = informerMemo();
  const stats = freshStatsMemo();
  for (let k = 0; k < runs; k++) await runPlaced(startRun({ brief: `run ${k}`, repo, workflowDir: dir, isolate: false }));
  const pass = (verifyRest: boolean) =>
    runWith(h.e, tickRun({ repo: ROOT, memo: rest, verifyRest }).pipe(Effect.provideService(Informer, informer)));
  const read = async () => {
    await runWith(
      h.e,
      runList(h.e, { home: ROOT, memo: informer, verify: true }, { memo: { said: new Map() } }, { fieldSelector: 'status.state=finished' }),
    );
    await runWith(h.e, Effect.provideService(statsRun({}, new Date(), { memo: stats, verify: true }), StoreRoot, ROOT));
  };
  for (let k = 0; k < 30; k++) {
    await pass(false);
    await h.signAll();
    const done = listRuns(ROOT).filter((r) => rest.runs.has(r.id)).length;
    if (done === runs) break;
  }
  await pass(true);
  await read();
  assert.equal(rest.runs.size, runs, 'every finished run is in the rest memo');
  assert.equal(informer.runs.size, runs, 'every finished run is in the informer');
  assert.equal(stats.runs.size, runs, 'every finished run is in the stats memo');
  return { h, rest, informer, stats, pass, read, repo, dir };
};

/** The heap the memos of a store of `runs` finished runs keep: held, less emptied. */
const kept = async (runs: number) => {
  const { rest, informer, stats } = await built(runs);
  const held = collect();
  rest.runs.clear();
  informer.runs.clear();
  stats.runs.clear();
  return held - collect();
};

/** What the memos may keep for a finished run, whatever its record holds: its judgement, its listed object and its facts. */
const BOUND = 64 * 1024;

test('what the memos keep of finished runs does not grow with the size of their records', async () => {
  const few = await kept(10);
  const many = await kept(60);
  const perRun = (many - few) / 50;
  assert.ok(
    perRun < BOUND,
    `each added finished run was kept as ${Math.round(perRun)} bytes, where its record holds ${3 * BODY.length} of frozen workflow`,
  );
});

test('the resting heap does not grow with passes: a run at work says a word each pass beside twenty finished runs', async () => {
  const { h, rest, informer, stats, pass, read, repo, dir } = await built(20);
  const open = await runPlaced(startRun({ brief: 'at work', repo, workflowDir: dir, isolate: false }));
  for (let k = 0; k < 3; k++) await pass(false);
  const said = async () => {
    const task = listRuns(ROOT).find((r) => r.id === open.id)?.steps.plan?.taskId;
    if (task) await Effect.runPromise(h.e.say(task, 'Keep going.'));
  };
  const round = async () => {
    await said();
    await pass(false);
    await read();
  };
  for (let k = 0; k < 2; k++) await round();
  const early = collect();
  for (let k = 0; k < 10; k++) await round();
  const late = collect();
  assert.ok(rest.runs.size + informer.runs.size + stats.runs.size > 0);
  assert.ok(late - early < 2 * 1024 * 1024, `ten more passes left ${late - early} bytes more in the heap`);
});
