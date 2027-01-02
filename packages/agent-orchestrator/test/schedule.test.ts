/**
 * A factory's schedules, started by the tick over a store of its own, told as stories on the stage (`story.ts`): a weekly fire over the
 * weeks — one run per due fire, to the second, once after any downtime, and never again once its run's files are removed; a fire held
 * behind the run cap and behind the queue, then started; a schedule written after its latest fire, then refused by its factory and kept
 * refused for that fire; and the end of daylight saving, neither skipped nor doubled. The level is a focused test; a due fire held by the
 * store's pause is a checkpoint of the pause's story, in `pause.test.ts`.
 *
 * When a schedule is due, and what its lines say, is pure, in `src/factory/schedule/schedule.test.ts`; its refusals as it is written, in
 * `src/factory/factory.store.test.ts`.
 *
 * A schedule's `now` is the wall's (`Date.now()`, in `startDue`): a wall decision, which `stage.clock()` — Effect's clock — does not move,
 * so each story steers `Date` with node's mock timers, at the fires' instants written as literals. The engine is a fake made by hand,
 * since the stage's stand-in keeps no tally for the tick (`tallied`): its tasks stay pending once filed, so a run started stays in
 * flight. Each story starts on an empty store (`aStore`), so none leaves a run in flight for the next. The store is the file's own, at
 * `ROOT`, given as `ENV`; `WF_MAX_RUNS` is read off it on every pass. `WF_VERIFY_REST=1` judges in full every run a pass answers
 * from its memo, and a difference throws.
 */
import {
  clearFactories,
  emptyRuns,
  factoryText,
  lastPassPlanted,
  listRuns,
  plantFactory,
  runRecord,
  runsNow,
  plantCard,
} from '../testing.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import type { Finishes } from 'test-kit/checkpoints';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { importsIn } from 'test-kit/imports';
import { TEAM } from './team.ts';
import { staged, story } from './story.ts';
import { promised } from './promised.ts';
import type { Engine } from '../src/runtime-client.ts';
import { tickRun, runWith as runEngine } from '../src/runner.ts';
import { addFactoryAt, attachWorkflowAt, setScheduleAt } from '../testing.ts';
import { told } from './typed.ts';
import { typed } from './typed.ts';
import { engineOf } from '../src/runtime-client.ts';
import { Effect } from 'effect';
import { readScheduleTries } from '../src/factory/schedule/schedule.store.ts';
import { storeKeyspace } from '../src/keyspace/keyspace.store.ts';

const ROOT = scratch('wf-schedule-');
/** The file's store and settings; `aStore` sets the cap on it. */
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_RUNS: undefined,
  WF_MAX_CONCURRENT: undefined,
};
const filesStore = runsNow(ROOT);
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
const { runWith } = stage;
/** `nemia`, as a person types it, its commands given this test's place. */
const main = (argv: string[], e?: Engine) => stage.main(argv, e);
/** A store verb typed, run on its entry's handler as the api calls it (`typed`), over `e`, given this test's place. */
const verb = (argv: string[], e?: Engine) => typed(argv, e, undefined, stage.place().place, ENV);
/**
 * A fake runtime whose tasks are all `pending` once filed: a run started stays in flight, and nothing it files is ever admitted. Made by
 * hand, since the tick asks the engine for a tally (`tallied`) the stage's stand-in does not keep.
 */
const runtime = () => {
  const filed = new Map<string, string>();
  const feed: Array<{ taskId: string; event: { kind: 'filed'; at: string } }> = [];
  const view = (id: string) => ({
    id,
    phase: 'pending',
    sessionId: null,
    state: { brief: filed.has(id) ? 'filed' : '', filedAt: filed.get(id), settled: null, stopRequested: false, said: [], attempts: [] },
  });
  return promised({
    tick: async () => ({ tasks: 0, actions: [], running: {}, views: [] }),
    admit: async () => [],
    view: async (id: string) => view(id),
    file: async (spec: { id: string }) => {
      filed.set(spec.id, new Date().toISOString());
      feed.push({ taskId: spec.id, event: { kind: 'filed', at: new Date().toISOString() } });
      return spec.id;
    },
    stop: async () => {},
    logs: async () => '(no output yet)',
    feed: async (after = 0) => ({ entries: feed.slice(after), cursor: feed.length }),
    list: async (ids?: readonly string[]) => ({
      views: (ids ?? [...filed.keys()]).filter((id) => filed.has(id)).map((id) => view(id)),
      unreadable: [],
    }),
  });
};

/** A repository with one commit and the tests' team under `workflows/`, so a factory's run has a base and a folder. */
const aTeamRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  fs.cpSync(TEAM, path.join(repo, 'workflows'), { recursive: true });
  return repo;
};

/**
 * A store with no runs (their records emptied: the keyspace keeps them), cards, tries, pause or factories, then the factory `solo` on a
 * repository of its own, attaching the team's `dev`, and the clock at `now`. The cap as given: `undefined` unsets it.
 */
const aStore = (t: Finishes, now: string, cap?: string) => {
  for (const dir of ['runs', 'inbox', 'queue', 'nemia', 'cordon']) {
    fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
  }
  lastPassPlanted(ROOT);
  clearFactories(ROOT);
  emptyRuns(ROOT);
  Effect.runSync(Effect.flatMap(storeKeyspace(ROOT), (ks) => ks.within((tx) => tx.rows.run('DELETE FROM schedule_tries'))));
  ENV.WF_MAX_RUNS = cap;
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(now) });
  const repo = aTeamRepo();
  addFactoryAt(ROOT, { name: 'solo', volumes: [repo].map((r) => `${r}:rw`) });
  attachWorkflowAt(ROOT, { factory: 'solo', workflow: 'dev' });
  return repo;
};

/** `solo` schedules `dev` at 9 AM, Montreal, each Monday — 13:00Z while daylight saving lasts. */
const weekly = () =>
  setScheduleAt(ROOT, { factory: 'solo', workflow: 'dev', cron: '0 9 * * 1', tz: 'America/Montreal', brief: 'Read the stats' });

/** The runs a schedule started, oldest fire first: the fire each was started for. */
const scheduledDues = () =>
  listRuns(ROOT)
    .flatMap((r) => (r.scheduled ? [r.scheduled.due] : []))
    .sort();

const MONDAY = '2026-10-05T13:00:00.000Z';

/** The run a pass's scheduled start started, or none. */
const startedBy = (pass: { scheduled?: unknown }) => {
  const at = pass.scheduled as { run?: string } | undefined;
  return at?.run;
};

describe('a weekly schedule over the weeks: one run a due fire, once after downtime, and never again once its run is removed', () => {
  let repo!: string;
  let e!: import('agent-runtime').EngineShape;
  beforeAll(() => {
    const t = teardowns();
    repo = aStore(t, '2026-10-04T12:00:00Z');
    weekly();
    e = runtime();
    return t.end;
  });
  const s = story(test);
  let latest = '';
  s.test('a pass on the fire itself, to the second, starts one run for it, on the factory, the fire on its record', async () => {
    vi.setSystemTime(Date.parse(MONDAY) + 400);
    const first = await runWith(e, tickRun());
    const [run] = listRuns(ROOT);
    assert.deepEqual(first.scheduled, { factory: 'solo', workflow: 'dev', due: MONDAY, run: run?.id });
    assert.deepEqual(
      [run?.scheduled, run?.factory, run?.brief, run?.repo, run?.workflowDir],
      [{ factory: 'solo', workflow: 'dev', due: MONDAY }, 'solo', 'Read the stats', repo, path.join(repo, 'workflows', 'dev')],
    );
    assert.deepEqual(runRecord(ROOT, run.id).scheduled, { factory: 'solo', workflow: 'dev', due: MONDAY }, 'read back off the record');
  });
  s.test('the next pass starts none', async () => {
    vi.setSystemTime(Date.parse(MONDAY) + 30_000);
    assert.deepEqual([(await runWith(e, tickRun())).scheduled, scheduledDues()], [undefined, [MONDAY]]);
  });
  s.test('a daemon down across three fires starts one run, for the latest, then none', async () => {
    vi.setSystemTime(Date.parse('2026-10-27T12:00:00Z'));
    latest = startedBy(await runWith(e, tickRun())) ?? '';
    assert.equal((await runWith(e, tickRun())).scheduled, undefined);
    assert.deepEqual(scheduledDues(), [MONDAY, '2026-10-26T13:00:00.000Z']);
  });
  s.test(
    'its run removed, as nemia delete runs removes it, the fire does not come back: the try the tick kept says it was started',
    async () => {
      filesStore.runs.forget(latest);
      assert.deepEqual(scheduledDues(), [MONDAY]);
      assert.equal((await runWith(e, tickRun())).scheduled, undefined);
      assert.deepEqual(scheduledDues(), [MONDAY]);
    },
  );
});

describe('a due fire waits behind the run cap and behind the queue, then starts', () => {
  let repo!: string;
  let e!: import('agent-runtime').EngineShape;
  beforeAll(() => {
    const t = teardowns();
    repo = aStore(t, '2026-10-04T12:00:00Z', '1');
    weekly();
    e = runtime();
    return t.end;
  });
  const s = story(test);
  s.test('REFUSED at a cap of 1 at shipped defaults: with one run in flight a due fire starts nothing', async () => {
    await main(['start', 'By hand', '--workflows', 'dev', '--factory', 'solo', '--repo', repo], e);
    await runWith(e, tickRun());
    vi.setSystemTime(Date.parse(MONDAY) + 30_000);
    const held = await runWith(e, tickRun());
    assert.deepEqual([held.scheduled, scheduledDues(), listRuns(ROOT).length], [undefined, [], 1]);
  });
  s.test('the cap lifted, it starts on the next pass', async () => {
    ENV.WF_MAX_RUNS = '2';
    await runWith(e, tickRun());
    assert.deepEqual(scheduledDues(), [MONDAY]);
    ENV.WF_MAX_RUNS = undefined;
  });
  s.test('the queue goes first: a queued card and the next due fire on one pass start the card alone', async () => {
    plantCard(ROOT, 'a-card', '---\nworkflow: dev\nfactory: solo\n---\nBuild it.\n');
    await verb(['inbox', 'queue', 'a-card'], e);
    vi.setSystemTime(Date.parse('2026-10-12T13:00:30Z'));
    const first = await runWith(e, tickRun());
    assert.deepEqual([first.queue && 'run' in first.queue, first.scheduled, scheduledDues()], [true, undefined, [MONDAY]]);
  });
  s.test('and the pass after starts the fire', async () => {
    const second = await runWith(e, tickRun());
    assert.deepEqual([startedBy(second) !== undefined, scheduledDues()], [true, [MONDAY, '2026-10-12T13:00:00.000Z']]);
  });
});

describe('a schedule written after its latest fire waits for its next; refused by its factory, it is kept refused for that fire alone', () => {
  let repo!: string;
  let e!: import('agent-runtime').EngineShape;
  beforeAll(() => {
    const t = teardowns();
    repo = aStore(t, '2026-10-05T14:00:00Z');
    weekly();
    e = runtime();
    return t.end;
  });
  const s = story(test);
  let why = '';
  s.test('written after its latest fire, it starts nothing before its next', async () => {
    vi.setSystemTime(Date.parse('2026-10-05T15:00:00Z'));
    assert.equal((await runWith(e, tickRun({ repo }))).scheduled, undefined);
  });
  s.test('at its next fire it starts', async () => {
    vi.setSystemTime(Date.parse('2026-10-12T13:00:05Z'));
    assert.equal((await runWith(e, tickRun({ repo }))).scheduled?.due, '2026-10-12T13:00:00.000Z');
  });
  s.test('REFUSED at shipped defaults: its workflow detached by hand, its next fire is refused and kept refused for it', async () => {
    plantFactory(ROOT, 'solo', JSON.stringify({ ...JSON.parse(factoryText(ROOT, 'solo') ?? '{}'), workflows: [] }, null, 2));
    vi.setSystemTime(Date.parse('2026-10-19T13:00:30Z'));
    const refused = await runWith(e, tickRun({ repo }));
    assert.ok(refused.scheduled && 'refused' in refused.scheduled, JSON.stringify(refused.scheduled));
    why = refused.scheduled.refused;
    assert.match(why, /dev/);
    const kept = Effect.runSync(readScheduleTries(ROOT))('solo', 'dev');
    assert.deepEqual([kept?.due, kept?.refused, kept?.why], ['2026-10-19T13:00:00.000Z', true, why]);
  });
  s.test('that fire is tried no more and said no more', async () => {
    assert.deepEqual([(await runWith(e, tickRun({ repo }))).scheduled, scheduledDues()], [undefined, ['2026-10-12T13:00:00.000Z']]);
  });
  s.test('and its next fire is tried again', async () => {
    vi.setSystemTime(Date.parse('2026-10-26T13:00:05Z'));
    const next = await runWith(e, tickRun({ repo }));
    assert.equal(next.scheduled && 'refused' in next.scheduled ? next.scheduled.due : undefined, '2026-10-26T13:00:00.000Z');
  });
});

test("with no binding naming Nemia, a due schedule starts all the same: the scheduled start reads no binding and no Nemia's lease", async (t) => {
  aStore(t, '2026-10-04T12:00:00Z');
  weekly();
  const e = runtime();
  vi.setSystemTime(Date.parse(MONDAY) + 30_000);
  await runWith(e, tickRun());
  assert.deepEqual(scheduledDues(), [MONDAY]);
  const source = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'factory', 'schedule', 'schedule.verb.ts'), 'utf8');
  const imports = importsIn(source).map((i) => i.spec);
  assert.ok(imports.includes('../../start/start.verb.ts'), 'the imports are read');
  assert.deepEqual(
    imports.filter((from) => /\/level\/|\/nemia\/|keep/.test(from)),
    [],
  );
});

test('across the end of daylight saving in Montreal, 2026-11-01, a daily fire at 1:30 AM is neither skipped nor doubled', async (t) => {
  aStore(t, '2026-10-30T12:00:00Z');
  setScheduleAt(ROOT, { factory: 'solo', workflow: 'dev', cron: '30 1 * * *', tz: 'America/Montreal', brief: 'Read the stats' });
  const e = runtime();
  for (let at = Date.parse('2026-10-31T00:15:00Z'); at <= Date.parse('2026-11-02T12:15:00Z'); at += 3_600_000) {
    vi.setSystemTime(at);
    await runWith(e, tickRun());
  }
  assert.deepEqual(scheduledDues(), ['2026-10-31T05:30:00.000Z', '2026-11-01T05:30:00.000Z', '2026-11-02T06:30:00.000Z']);
});

test('a factory with no repository schedules the shipped stats-review, and its fire starts a run of it', async (t) => {
  aStore(t, '2026-10-04T12:00:00Z');
  addFactoryAt(ROOT, { name: 'bare', volumes: [] });
  attachWorkflowAt(ROOT, { factory: 'bare', workflow: 'stats-review' });
  setScheduleAt(ROOT, { factory: 'bare', workflow: 'stats-review', cron: '0 9 * * 1', tz: 'America/Montreal', brief: 'Read the stats' });
  vi.setSystemTime(Date.parse(MONDAY) + 30_000);
  const id = startedBy(await runWith(runtime(), tickRun()));
  const run = listRuns(ROOT).find((r) => r.id === id);
  assert.deepEqual([run?.factory, run?.scheduled?.due], ['bare', MONDAY]);
});

/** The schedule `schedule` planted in the factory `name`'s file by hand, as an older `nemia` wrote it: no write's refusal reads it. */
const planted = (name: string, workflow: string, schedule: Record<string, string>) => {
  const was = JSON.parse(factoryText(ROOT, name) ?? '{}') as Record<string, unknown>;
  plantFactory(ROOT, name, `${JSON.stringify({ ...was, schedules: { [workflow]: schedule } })}\n`);
};

describe("an old schedule's repository is read and ignored: its run starts on the repository the factory's wiring names", () => {
  let named!: string;
  let wired!: string;
  let e!: import('agent-runtime').EngineShape;
  beforeAll(() => {
    const t = teardowns();
    aStore(t, '2026-10-04T12:00:00Z');
    named = aTeamRepo();
    wired = aTeamRepo();
    addFactoryAt(ROOT, { name: 'duo', volumes: [named, wired].map((r) => `${r}:rw`) });
    attachWorkflowAt(ROOT, { factory: 'duo', workflow: 'dev' });
    e = runtime();
    return t.end;
  });
  const s = story(test);
  s.test('REFUSED: a workflow the wiring places on neither repository is refused on its fire, naming the attach', async () => {
    planted('duo', 'dev', {
      cron: '0 9 * * 1',
      tz: 'America/Montreal',
      brief: 'Read the stats',
      repo: named,
      since: '2026-10-01T00:00:00Z',
    });
    vi.setSystemTime(Date.parse(MONDAY) + 400);
    const pass = await runWith(e, tickRun());
    const at = pass.scheduled as { refused?: string } | undefined;
    assert.match(at?.refused ?? '', /nemia edit factories\/duo/);
    assert.deepEqual(scheduledDues(), []);
  });
  s.test('wired to the other repository, its next fire starts on that one, not on the one the schedule names', async () => {
    attachWorkflowAt(ROOT, { factory: 'duo', workflow: 'dev', repo: path.basename(wired) });
    planted('duo', 'dev', {
      cron: '0 9 * * 1',
      tz: 'America/Montreal',
      brief: 'Read the stats',
      repo: named,
      since: '2026-10-01T00:00:00Z',
    });
    vi.setSystemTime(Date.parse('2026-10-12T13:00:00.000Z') + 400);
    const id = startedBy(await runWith(e, tickRun()));
    const run = listRuns(ROOT).find((r) => r.id === id);
    assert.deepEqual([run?.factory, run?.repo, run?.workflowDir], ['duo', wired, path.join(wired, 'workflows', 'dev')]);
  });
});
