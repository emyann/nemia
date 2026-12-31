/**
 * The run as one object (`runObject`), on runs started and advanced over the stand-ins in several phases: it decodes through
 * `RunObject.Run`; its status's judged fields are the list's row's for the same run, from the one function both call (`judgedFields`);
 * and each step's current try is the short of what the try's own entry answers (`stepTry`, `tryShort`). Then the sub-resources of a run's
 * step through their reads — its tries, one try, its closeout and what it was told — and an
 * unknown step or try refused by its kind, exit 2. And the record read.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`; each test empties the store's runs first.
 */
import { emptyRuns, runRecord } from '../testing.ts';
import { beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../place/memory/index.ts';
import { eachTest, runGiven, runOver } from './placed.ts';
import { howOf } from '../src/summary/how.verb.ts';
import { runsSummarized } from '../src/summary/summary.verb.ts';
import type { RunSummary } from '../src/summary/run-summary.verb.ts';
import { EngineService as RunsEngine, engineOf } from '../src/runtime-client.ts';
import {
  advanceRun,
  approveRun,
  recordOf,
  startRun,
  stepTold,
  stepTries,
  stepTry,
  runWith as runEngine,
  RunObject,
  runObject,
} from '../src/runner.ts';
import { tryShort } from '../src/object/run.verb.ts';
import { Informer, informerMemo, passStarted } from '../src/rest/informer.verb.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { runStatusesPassed } from '../src/run-status/run-status.verb.ts';
import { SUMMARY_MAX, summaryLine } from '../src/closeout/envelope.ts';
import { artifactsDir } from '../src/store-files/paths.store.ts';
import { NotFound } from '../src/refusal/refusal.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-run-object-');
const RUNS_DIR = path.join(ROOT, 'runs');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_DEFAULT_FACTORY_STARTS: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
/** Every run's summary, as the whole list judges it (`runsSummarized`), read through the informer and filings `kept` hands. */
const RUNS = {
  handler: (_args: object, kept?: Parameters<typeof howOf>[0]) =>
    Effect.gen(function* () {
      return yield* runsSummarized(yield* RunsEngine, yield* howOf(kept));
    }),
};

const stand = eachTest(testPlace);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);
const engine = eachTest(testEngine);
const e = () => engineOf(engine().layer);

beforeEach(() => {
  fs.rmSync(RUNS_DIR, { recursive: true, force: true });
  emptyRuns(ROOT);
  fs.mkdirSync(RUNS_DIR, { recursive: true });
});

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/** The step's status on the run's object `id`. */
const statusOf = async (id: string, step: string) => {
  const answer = await object(id);
  assert.ok(!('unjudged' in answer), `${id} is judged`);
  const status = answer.status.steps.find((s) => s.name === step);
  assert.ok(status, `${id} has ${step}`);
  return status;
};

/** A workflow folder of the steps named, each after those `after` gives it. */
const folder = (steps: Record<string, string | null>) => {
  const dir = scratch('wf-run-object-team-');
  for (const [name, after] of Object.entries(steps)) {
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, `${name}.md`), `---\nkind: step\n${after ? `after: ${after}\n` : ''}place: git\n---\n${name} it\n`);
  }
  return dir;
};

/** A run started in a repository of its own and advanced one pass, so its roots are filed. */
const started = async (steps: Record<string, string | null>, gates: string[] = []) => {
  const repo = scratch('wf-run-object-repo-');
  stand().world.repository(repo, {});
  const run = await runPlaced(startRun({ brief: 'object me', repo, workflowDir: folder(steps), gates }));
  await runWith(e(), advanceRun(runRecord(ROOT, run.id)));
  return run.id;
};

const advanced = (id: string) => runWith(e(), advanceRun(runRecord(ROOT, id)));

/** Runs in three phases: in flight, finished, and waiting at a gate. */
const threeRuns = async () => {
  const flight = await started({ work: null });
  engine().settle(`${flight}-work`, 'working');
  const done = await started({ work: null });
  engine().settle(`${done}-work`, 'succeeded', { closeout: SIGNED });
  await advanced(done);
  const gated = await started({ plan: null, build: 'plan' }, ['plan']);
  engine().settle(`${gated}-plan`, 'succeeded', { closeout: SIGNED });
  await advanced(gated);
  return [flight, done, gated];
};

/** The object of the run `id`, given the store's root. */
const object = async (id: string) =>
  await runWith(e(), Effect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), StoreRoot, ROOT));

/** What the effect answers, given the store's root, as the api's handlers run it. */
const viaRoot = <A, E, R>(read: Effect.Effect<A, E, R>) => runWith<A, E>(e(), Effect.provideService(read, StoreRoot, ROOT) as never);

/** What a promise rejects with. */
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (err) {
    return err as { exitCode?: number };
  }
  assert.fail('it answered where it should have refused');
};

test('runObject: the run as one object, its status the list’s judged fields, its current tries the TRY entry’s', async () => {
  const ids = await threeRuns();
  const rows = await runWith<RunSummary[], never>(e(), RUNS.handler({}) as never);
  const phases = new Set<string>();
  let compared = 0;
  for (const id of ids) {
    const answer = await object(id);
    assert.ok(!('unjudged' in answer), `${id} is judged`);
    const run = Schema.decodeUnknownSync(RunObject.Run)(answer);
    assert.deepEqual(run, answer, `${id}: the object decodes whole, no field outside its Schema`);
    assert.equal(run.apiVersion, 'nemia/v1');
    assert.equal(run.kind, 'Run');
    assert.equal(run.metadata.name, id);
    assert.ok(
      typeof run.metadata.resourceVersion === 'string' && run.metadata.resourceVersion !== '',
      `${id}: it carries a resourceVersion`,
    );
    const again = await object(id);
    assert.ok(!('unjudged' in again));
    assert.equal(again.metadata.resourceVersion, run.metadata.resourceVersion, `${id}: read again unchanged, the same resourceVersion`);
    assert.equal(run.metadata.namespace, run.metadata.labels.factory, `${id}: its namespace is its factory, default for none`);
    const row = rows.find((r) => r.id === id);
    assert.ok(row);
    for (const step of row.steps)
      assert.equal(
        run.spec.steps.find((s) => s.name === step.name)?.agent ?? null,
        step.agent,
        `${id}: ${step.name}'s agent, as the row says it`,
      );
    const keys = [
      'status',
      'phase',
      'reason',
      'on',
      'via',
      'moving',
      'cost',
      'atWork',
      'tokens',
      'waiting',
      'holding',
      'toDecide',
    ] as const;
    for (const key of keys) assert.deepEqual(run.status[key], row[key], `${id}: ${key} as the list says it`);
    phases.add(run.status.phase);
    for (const step of run.status.steps) {
      if (step.current === null) continue;
      compared++;
      const one = await viaRoot(stepTry(id, step.name, String(step.current.try)));
      assert.deepEqual(step.current, tryShort(one), `${id}/${step.name}: the current try is the one the step read answers`);
    }
  }
  assert.equal(phases.size, 3, 'three runs in three phases');
  assert.ok(compared >= 3, 'a current try compared on each run');
});

test("a step's current try carries its sign-off in one line, null where it has none or its closeout does not read", async () => {
  const id = await started({ a: null, b: null, c: null, d: null });
  const long = `${'word '.repeat(40)}end\nsecond line`;
  engine().settle(`${id}-a`, 'succeeded', { closeout: { ...SIGNED, summary: long } });
  engine().settle(`${id}-b`, 'succeeded', {
    closeout: { apiVersion: 'nemia/v9', outcome: 'done', summary: 'x', artifacts: [], needs: null },
  });
  engine().settle(`${id}-c`, 'working');
  engine().settle(`${id}-d`, 'succeeded', { closeout: SIGNED });
  await advanced(id);
  const a = (await statusOf(id, 'a')).current?.summary;
  assert.equal(a, summaryLine(long));
  assert.ok(a !== null && a !== undefined && a.length <= SUMMARY_MAX && a.endsWith('…'));
  assert.equal((await statusOf(id, 'b')).current?.summary, null);
  assert.equal((await statusOf(id, 'c')).current?.summary, null);
  assert.equal((await statusOf(id, 'd')).current?.summary, 'did it');
});

test('a run serves each handoff its steps read, so every consumes edge of its graph names a thing in its target step', async () => {
  const dir = scratch('wf-run-object-reads-');
  const schema = JSON.stringify({
    type: 'object',
    properties: { surface: { type: 'string', enum: ['web', 'docs'] } },
    required: ['surface'],
    additionalProperties: false,
  });
  const files: Record<string, string> = {
    'WORKFLOW.md': '---\ndescription: A test workflow.\n---\n',
    'plan.md': '---\nkind: step\nplace: git\nproduces: scope\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': schema,
    'triage.md':
      '---\nkind: condition\nplace: git\nroutes: { build: ship, docs: end }\nroute: { from: scope.surface, table: { web: build, docs: docs } }\n---\nroute it\n',
    'ship.md': '---\nkind: step\nplace: git\n---\nship it\n',
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  const repo = scratch('wf-run-object-repo-');
  stand().world.repository(repo, {});
  const run = await runPlaced(startRun({ brief: 'object me', repo, workflowDir: dir, gates: [] }));
  const answer = await object(run.id);
  assert.ok(!('unjudged' in answer));
  const served = new Map(answer.spec.steps.map((s) => [s.name, s.consumes]));
  assert.deepEqual(served.get('triage'), ['scope']);
  const edges = answer.status.graph.edges.flatMap((edge) => (edge.kind === 'consumes' ? [edge] : []));
  assert.ok(edges.length > 0);
  for (const edge of edges) assert.ok(served.get(edge.to)?.includes(edge.thing), `${edge.to} serves ${edge.thing}`);
});

test("a finished run serves each step's route read alone: its judgement let go, and its recorded status written before runs said it", async () => {
  const dir = scratch('wf-run-object-route-');
  const surface = {
    type: 'object',
    properties: { surface: { type: 'string', enum: ['web', 'docs'] } },
    required: ['surface'],
    additionalProperties: false,
  };
  const files: Record<string, string> = {
    'WORKFLOW.md': '---\ndescription: A test workflow.\n---\n',
    'plan.md': '---\nkind: step\nplace: git\nproduces: scope\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': JSON.stringify(surface),
    'triage.md':
      '---\nkind: condition\nplace: git\nroutes: { build: ship, docs: write }\nroute: { from: scope.surface, table: { web: build, docs: docs } }\n---\nroute it\n',
    'ship.md': '---\nkind: step\nplace: git\n---\nship it\n',
    'write.md': '---\nkind: step\nplace: git\n---\nwrite it\n',
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  const repo = scratch('wf-run-object-repo-');
  stand().world.repository(repo, {});
  const { id } = await runPlaced(startRun({ brief: 'object me', repo, workflowDir: dir }));
  await advanced(id);
  engine().settle(`${id}-plan`, 'succeeded', { closeout: { ...SIGNED, surface: 'web' } });
  await advanced(id);
  engine().settle(`${id}-ship`, 'succeeded', { closeout: SIGNED });
  await advanced(id);

  const memo = informerMemo();
  passStarted(memo);
  const readAlone = () => viaRoot(Effect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), Informer, memo));
  const routesOf = (answer: { status: { steps: readonly { name: string; route?: unknown }[] } }) =>
    Object.fromEntries(answer.status.steps.map((s) => [s.name, s.route]));
  const routes = {
    plan: undefined,
    triage: { kind: 'took', route: 'build', by: 'table' },
    ship: undefined,
    write: { kind: 'skipped', condition: 'triage', route: 'build' },
  };
  const whole = await readAlone();
  assert.ok(!('unjudged' in whole));
  assert.equal(whole.status.phase, 'succeeded');
  assert.deepEqual(routesOf(whole), routes);
  memo.whole.clear();
  const again = await readAlone();
  assert.ok(!('unjudged' in again));
  assert.deepEqual(routesOf(again), routes, 'judged again off the record once its judgement was let go');

  const keyspace = await viaRoot(keyspaceAt(keyspaceFile(ROOT)));
  await viaRoot(runStatusesPassed(e()));
  const listed = async () => (await viaRoot(runList({}))).items.find((item) => item.metadata.name === id);
  const today = await listed();
  assert.ok(today);
  assert.deepEqual(routesOf(today), routes, 'a list item recorded now says it too');
  const recorded = await viaRoot(keyspace.rows.all<{ readonly status: string }>('SELECT status FROM runs WHERE name = ?', [id]));
  const old = JSON.parse(recorded[0]?.status ?? '') as { status: { steps: { route?: unknown }[] } };
  for (const step of old.status.steps) delete step.route;
  await viaRoot(keyspace.within((tx) => tx.rows.run('UPDATE runs SET status = ? WHERE name = ?', [JSON.stringify(old), id])));
  const before = await listed();
  assert.ok(before, 'a status recorded before runs said it is an item still');
  assert.ok(before.status.steps.every((s) => !('route' in s)));
  Schema.decodeUnknownSync(RunObject.Run)(before);
  const alone = await readAlone();
  assert.ok(!('unjudged' in alone));
  assert.deepEqual(routesOf(alone), routes);
});

test('a lane into a node that starts a run for each part says how many its maker listed, before the node acts and after', async () => {
  const properties = { parts: { 'x-shape': 'parts', description: 'The parts to start.' } };
  const files: Record<string, string> = {
    'WORKFLOW.md': '---\ndescription: A test workflow.\n---\n',
    'plan.md': '---\nkind: step\nplace: git\nproduces: scope\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': JSON.stringify({ type: 'object', properties, required: ['parts'], additionalProperties: false }),
    'ship.md': '---\nkind: workflow\nplace: git\nworkflow: deliver\nforEach: scope.parts\n---\nsend each on\n',
  };
  const dir = scratch('wf-run-object-parts-');
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  const repo = scratch('wf-run-object-repo-');
  stand().world.repository(repo, { 'a.txt': 'one\n' });
  const deliver = path.join(repo, 'workflows', 'deliver');
  fs.mkdirSync(deliver, { recursive: true });
  fs.writeFileSync(path.join(deliver, 'WORKFLOW.md'), files['WORKFLOW.md'] ?? '');
  fs.writeFileSync(path.join(deliver, 'build.md'), '---\nkind: step\nplace: git\n---\nbuild it\n');
  const { id } = await runPlaced(startRun({ brief: 'split me', repo, workflowDir: dir, gates: ['plan'] }));
  await advanced(id);

  const pageAndListLanes = async () =>
    Promise.all(
      [false, true].map(async (listed) => {
        const answer = await viaRoot(runObject(runRecord(ROOT, id), { memo: { said: new Map() }, listed }));
        assert.ok(!('unjudged' in answer));
        return answer.status.graph.edges.find((edge) => edge.kind === 'after' && edge.to === 'ship');
      }),
    );
  const lane = { from: 'plan', to: 'ship', kind: 'after', field: 'parts' };
  assert.deepEqual(await pageAndListLanes(), [lane, lane], 'no count before the maker signs off');

  const part = (name: string) => ({ name, title: `area: ${name}`, brief: `Do ${name}.`, after: [] });
  engine().settle(`${id}-plan`, 'succeeded', { closeout: { ...SIGNED, parts: [part('first'), part('second')] } });
  await advanced(id);
  assert.equal((await statusOf(id, 'ship')).sent, undefined, 'the gate holds the node');
  assert.deepEqual(await pageAndListLanes(), [
    { ...lane, count: 2 },
    { ...lane, count: 2 },
  ]);

  await runWith(e(), approveRun(id, 'plan'));
  await advanced(id);
  const sent = (await statusOf(id, 'ship')).sent;
  assert.ok(sent && 'runs' in sent && sent.runs.length === 2);
  assert.deepEqual((await pageAndListLanes())[0], { ...lane, count: 2 });
});

test('the sub-resources of a step: its tries, one, its closeout and what it was told; an unknown step or try refused', async () => {
  const id = await started({ work: null });
  engine().settle(`${id}-work`, 'succeeded', { closeout: SIGNED });
  await advanced(id);
  const tries = await viaRoot(stepTries(id, 'work'));
  assert.deepEqual(
    tries.tries.map((t) => t.try),
    [1],
  );
  const one = await viaRoot(stepTry(id, 'work'));
  assert.equal(one.try, 1, 'the latest try by default');
  assert.equal(one.closeout?.summary, 'did it');
  const told = await viaRoot(stepTold(id, 'work'));
  assert.equal(typeof told.told, 'string');
  assert.ok(told.body?.includes('work it'), 'what it was told carries its own body in the workflow');
  for (const [answer, schema, name] of [
    [tries, RunObject.StepTries, 'StepTries'],
    [one, RunObject.StepTry, 'StepTry'],
    [told, RunObject.StepTold, 'StepTold'],
  ] as const) {
    assert.deepEqual(Schema.decodeUnknownSync(schema)(answer), answer, `the answer decodes whole through ${name}`);
  }
  for (const [asked, field] of [
    [viaRoot(stepTries(id, 'ghost')), 'steps[ghost]'],
    [viaRoot(stepTry(id, 'work', '9')), 'steps[work].tries[9]'],
    [viaRoot(stepTold(id, 'ghost')), 'steps[ghost]'],
  ] as const) {
    const err = await refusal(asked);
    assert.ok(err instanceof NotFound, 'refused as missing');
    assert.equal(err.exitCode, 2);
    assert.deepEqual(err.details, { kind: 'Run', name: id, causes: [{ reason: 'FieldValueNotFound', field }] });
  }
});

test('a read of one step reads its own check, no workflow folder and no other run, whatever the run and the store hold', async () => {
  const workflowDir = folder({ plan: null, work: null });
  for (const name of ['plan', 'work'])
    fs.writeFileSync(path.join(workflowDir, `${name}.md`), `---\nkind: step\nplace: git\ncheck: npm test\n---\n${name} it\n`);
  const repo = scratch('wf-run-object-repo-');
  stand().world.repository(repo, {});
  const { id } = await runPlaced(startRun({ brief: 'object me', repo, workflowDir }));
  await advanced(id);
  for (const name of ['plan', 'work']) engine().settle(`${id}-${name}`, 'succeeded', { closeout: SIGNED });
  await advanced(id);
  for (const name of ['plan', 'work'])
    engine().settle(`${id}-${name}-check`, 'failed', { exitCode: 1, printed: { stdout: `${name} ran\n`, stderr: `${name} broke\n` } });

  const outputs: string[] = [];
  const everyStamp: string[] = [];
  const counted = {
    ...e(),
    output: (...asked: Parameters<ReturnType<typeof e>['output']>) => (outputs.push(asked[0]), e().output(...asked)),
  };
  const memo = informerMemo();
  passStarted(memo);
  const read = <A, E, R>(program: Effect.Effect<A, E, R>) =>
    runWith<A, E>(
      counted,
      Effect.gen(function* () {
        const door = yield* RunDoor;
        const runs = { ...door.runs, stamps: () => (everyStamp.push('asked'), door.runs.stamps()) };
        return yield* Effect.provideService(program, RunDoor, { ...door, runs });
      }).pipe(Effect.provideService(Informer, memo), Effect.provideService(StoreRoot, ROOT)) as never,
    );
  const onPage = (await statusOf(id, 'work')).check;
  const listed = vi.spyOn(fs, 'readdirSync');
  const { tries } = await read(stepTries(id, 'work'));
  assert.deepEqual([tries[0]?.check?.refused?.stdout?.lines, tries[0]?.check?.refused?.stderr.lines], [['work ran'], ['work broke']]);
  assert.deepEqual([...new Set(outputs)], [`${id}-work-check`], "no other step's check is read");
  assert.equal(tries[0]?.check?.blocker?.reason, 'CheckFailed', 'what blocks is served with its ways out');
  assert.deepEqual(tries[0]?.check, onPage, "the check is the run object's");
  outputs.length = 0;
  const told = await read(stepTold(id, 'work'));
  assert.ok(told.body?.includes('work it'), 'the steps are those the run froze');
  assert.deepEqual(outputs, [], 'what a step was told reads no check');
  assert.deepEqual(
    listed.mock.calls.map(([dir]) => String(dir)).filter((dir) => dir.startsWith(workflowDir)),
    [],
    'a run that froze its steps is not read through its folder',
  );
  assert.deepEqual(everyStamp, [], "the run's own stamp alone is read");
  assert.ok(memo.runs.has(id), 'and its judgement is kept');
});

test('the record read answers the record', async () => {
  const id = await started({ work: null });
  const raw = await viaRoot(recordOf(id));
  assert.equal((raw as { id?: string }).id, id);
  assert.ok('steps' in raw);
});

test("a step says what its files folder holds as totals, the run's own closeout.json left out; one unread says why, the others whole", async () => {
  const id = await started({ work: null, after: 'work' });
  const dir = artifactsDir(ROOT, { id }, 'work');
  fs.mkdirSync(path.join(dir, 'deep'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'notes.md'), 'named');
  fs.writeFileSync(path.join(dir, 'shot.png'), 'unnamed');
  fs.writeFileSync(path.join(dir, 'closeout.json'), '{}');
  fs.writeFileSync(path.join(dir, 'deep', 'raw.json'), '[]');
  const top = { count: 2, size: 12, gone: 0, deeper: true, error: null };
  assert.deepEqual((await statusOf(id, 'work')).products, top, 'at work, the top of its folder alone');
  engine().settle(`${id}-work`, 'succeeded', { closeout: { ...SIGNED, artifacts: [path.join(dir, 'notes.md')] } });
  fs.chmodSync(path.join(dir, 'deep'), 0o000);
  try {
    await advanced(id);
    const unlisted = (await statusOf(id, 'work')).products;
    assert.deepEqual(unlisted, top, 'signed off, a listing that fails leaves what the disk says');
    fs.chmodSync(dir, 0o000);
    const unread = (await statusOf(id, 'work')).products;
    assert.equal(unread?.count, 0);
    assert.match(unread?.error ?? '', /EACCES/);
    assert.equal((await statusOf(id, 'after')).products?.error ?? null, null, 'the other steps are whole');
  } finally {
    fs.chmodSync(dir, 0o755);
    fs.chmodSync(path.join(dir, 'deep'), 0o755);
  }
  assert.deepEqual(
    (await statusOf(id, 'work')).products,
    { count: 3, size: 14, gone: 0, deeper: false, error: null },
    'listed as it is read',
  );
});

test("a run's spec says each step's declared fields in order, with their shapes, and the closeout serves the shapes", async () => {
  const dir = scratch('wf-run-object-shaped-');
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'work.md'), '---\nkind: step\nplace: git\noutput: work.schema.json\n---\nwork it\n');
  const properties = { pr: { 'x-shape': 'link' }, notes: { type: 'string' }, head: { 'x-shape': 'commit' } };
  const schema = { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
  fs.writeFileSync(path.join(dir, 'work.schema.json'), JSON.stringify(schema));
  const repo = scratch('wf-run-object-repo-');
  stand().world.repository(repo, {});
  const { id } = await runPlaced(startRun({ brief: 'shape me', repo, workflowDir: dir }));
  await advanced(id);
  const answer = await object(id);
  assert.ok(!('unjudged' in answer));
  assert.deepEqual(answer.spec.steps.find((s) => s.name === 'work')?.fields, [
    { name: 'pr', shape: 'link' },
    { name: 'notes', shape: null },
    { name: 'head', shape: 'commit' },
  ]);
  engine().settle(`${id}-work`, 'succeeded', { closeout: { ...SIGNED, pr: 'https://x.test/pr/1', notes: 'n', head: null } });
  await advanced(id);
  const closeout = await viaRoot(stepTry(id, 'work'));
  assert.deepEqual(closeout.closeout?.shapes, { pr: 'link', head: 'commit' });
  assert.deepEqual(
    closeout.closeout?.view,
    {
      source: 'default',
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['field:pr', 'field:notes'] },
        'field:pr': { type: 'Link', props: { href: { $state: '/output/pr' } }, children: [] },
        'field:notes': { type: 'Prose', props: { text: { $state: '/output/notes' } }, children: [] },
      },
    },
    'its view names each field it gave, by the part its shape or its type picks, and repeats no value',
  );
});
