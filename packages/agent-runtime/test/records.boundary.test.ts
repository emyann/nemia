/**
 * What the harnesses recorded of settled tasks' sessions, removed through the engine over the real files: `removeRecords`, `forget` with
 * `records`, and `strayRecords`. The machine user's own harness folder is a home of this file's, set before `src` loads, and holds planted
 * records every call must leave and name, reached by its own path and through links. No session is started: each task's journal is written
 * through the store.
 */
import { beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { scratch } from 'test-kit/scratch';
import type { EngineOptions, Event, RunnerOps } from '../src/index.ts';

const HOME = scratch('ae-records-home-');
process.env.HOME = HOME;
delete process.env.CLAUDE_CONFIG_DIR;
delete process.env.CODEX_HOME;
const { codex, Engine, Journal } = await import('../src/index.ts');
const { TaskId } = await import('../src/core/model.ts');
const { asyncOps } = await import('./promise-runner.ts');
const { builtEngine } = await import('./engine.ts');

const USERS = path.join(HOME, '.claude');
const at = '2026-12-30T10:00:00.000Z';

/** Three sessions' ids, each test's its own, since the user's folder is one for them all. */
let [S1, S2, S3] = [randomUUID(), randomUUID(), randomUUID()];
beforeEach(() => {
  [S1, S2, S3] = [randomUUID(), randomUUID(), randomUUID()];
});

/** A store and the harness folder a caller hands its tasks, with an engine over it. */
const stand = (harnesses: EngineOptions['harnesses'] = { claude: 'claude', codex }) => {
  const root = scratch('ae-records-root-');
  const handed = path.join(root, 'handed');
  return { root, handed, engine: builtEngine(Engine.layer({ root, harnesses, defaultHarness: 'claude' })) };
};

/** A transcript of `session` and the folder beside it, in a project of the harness folder `folder`; answers both paths. */
const recorded = (folder: string, session: string, project = '-r') => {
  const file = path.join(folder, 'projects', project, `${session}.jsonl`);
  const beside = path.join(folder, 'projects', project, session);
  fs.mkdirSync(path.join(beside, 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(beside, 'subagents', 'a.jsonl'), 'x'.repeat(4096));
  fs.writeFileSync(file, 'x'.repeat(8192));
  return [file, beside].sort();
};

const there = (paths: readonly string[]) => paths.map((p) => fs.existsSync(p));

/** The run file a worker of `harness` leaves of the task's first attempt, naming its folders `o`. */
const ran = (
  root: string,
  taskId: string,
  o: { harnessFolder?: string; sessionFolder?: string; nativeId?: string },
  harness = 'claude',
) => {
  const runs = path.join(root, 'runs', harness);
  fs.mkdirSync(runs, { recursive: true });
  const file = { name: `ae/${taskId}/1`, state: 'done', pid: 1, heartbeatAt: at, logFile: 'x.log', ...o };
  fs.writeFileSync(path.join(runs, `ae_${taskId}_1.json`), JSON.stringify(file));
};

/** A task of one attempt on the store at `root`, settled unless told otherwise, its session known by `nativeId` once it has ended. */
const journalled = async (
  root: string,
  taskId: string,
  o: {
    harness?: string;
    harnessFolder?: string;
    nativeId?: string;
    resumeFrom?: string;
    settled?: boolean;
    started?: string;
    attempts?: number;
  } = {},
) => {
  const events: Event[] = [
    {
      kind: 'filed',
      at,
      brief: `do ${taskId}`,
      cwd: '/r',
      harness: o.harness ?? 'claude',
      ...(o.harnessFolder ? { config: { harnessFolder: o.harnessFolder } } : {}),
      ...(o.resumeFrom ? { resumeFrom: o.resumeFrom } : {}),
    },
  ];
  for (let attempt = 1; attempt <= (o.attempts ?? 1); attempt++) {
    events.push({ kind: 'starting', at: o.started ?? at, attempt }, { kind: 'spawned', at, attempt });
    if (o.settled !== false)
      events.push({
        kind: 'ended',
        at,
        attempt,
        sessionId: `job-${taskId}`,
        observed: 'succeeded',
        reason: 'harness',
        ...(o.nativeId ? { nativeId: o.nativeId } : {}),
      });
  }
  if (o.settled !== false) events.push({ kind: 'settled', at, outcome: 'succeeded' });
  await Effect.runPromise(
    Effect.gen(function* () {
      const j = yield* Journal;
      for (const event of events) yield* j.append(TaskId.read(taskId), event);
    }).pipe(Effect.provide(Journal.files(root))) as Effect.Effect<void>,
  );
};

const run = Effect.runPromise;
const kinds = (root: string, taskId: string) =>
  fs
    .readFileSync(path.join(root, 'tasks', `${taskId}.jsonl`), 'utf8')
    .trim()
    .split('\n')
    .map((line) => Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Struct({ kind: Schema.String })))(line).kind);

describe('removeRecords: a settled task’s transcripts go and the task reads as it did', () => {
  test('counted first and still there, then gone, the journal reading as before and the transcript as removed; a second call finds nothing', async () => {
    const { root, handed, engine } = stand();
    await journalled(root, 't1', { harnessFolder: handed, nativeId: S1 });
    ran(root, 't1', { harnessFolder: handed, nativeId: S1 });
    const paths = recorded(handed, S1);
    const before = await run(engine.view('t1'));
    assert.equal((await run(engine.transcript('t1'))).gone, undefined, 'a transcript there is not gone');
    const dry = await run(engine.removeRecords(['t1']));
    assert.deepEqual([dry.removed, there(paths)], [false, [true, true]]);
    const size = (await run(engine.kept())).tasks[0]?.sessions;
    const [said] = dry.tasks[0]?.sessions ?? [];
    assert.ok(said && said.bytes > 0);
    assert.deepEqual(size, [{ name: 'ae/t1/1', sessionId: S1, place: 'Handed', bytes: said.bytes }], 'and kept says the same size');
    assert.deepEqual([said.name, [...said.removed].sort(), said.left], ['ae/t1/1', paths, []]);

    const done = await run(engine.removeRecords(['t1'], { yes: true }));
    assert.deepEqual(done, { ...dry, removed: true }, 'what goes is what was counted');
    assert.deepEqual(there(paths), [false, false]);
    const after = await run(engine.view('t1'));
    assert.deepEqual([after.phase, after.state.attempts, after.state.settled], [before.phase, before.state.attempts, before.state.settled]);
    const read = await run(engine.transcript('t1'));
    assert.deepEqual([read.events, read.gone], [[], 'removed']);
    assert.equal((await run(engine.kept())).tasks[0]?.records, undefined);

    const again = await run(engine.removeRecords(['t1'], { yes: true }));
    assert.deepEqual(again, { removed: true, tasks: [{ taskId: 't1', sessions: [], left: [] }] });
    assert.equal(kinds(root, 't1').filter((kind) => kind === 'records-let-go').length, 1, 'and says it once');
  });

  test('a session two tasks name stays until the last lets it go, or goes when both are asked', async () => {
    const { root, handed, engine } = stand();
    await journalled(root, 'first', { harnessFolder: handed, nativeId: S1 });
    await journalled(root, 'second', { harnessFolder: handed, nativeId: S2, resumeFrom: S1 });
    ran(root, 'first', { harnessFolder: handed, nativeId: S1 });
    const [shared, own] = [recorded(handed, S1), recorded(handed, S2)];
    const sized = (await run(engine.kept())).tasks.map((t) => t.sessions?.map((s) => [s.sessionId, s.countedIn]));
    assert.deepEqual(
      sized,
      [
        [[S1, undefined]],
        [
          [S2, undefined],
          [S1, 'first'],
        ],
      ],
      'counted for the first alone',
    );
    const both = await run(engine.removeRecords(['first', 'second']));
    assert.deepEqual(both.tasks.flatMap((t) => t.sessions.flatMap((s) => s.removed)).sort(), [...shared, ...own].sort());

    const one = await run(engine.removeRecords(['first'], { yes: true }));
    assert.deepEqual(
      one.tasks[0]?.sessions[0]?.left.map((l) => [l.reason, l.tasks]),
      [
        ['Named', ['second']],
        ['Named', ['second']],
      ],
    );
    assert.deepEqual([one.tasks[0]?.sessions[0]?.bytes, there(shared)], [0, [true, true]]);
    assert.equal((await run(engine.transcript('first'))).gone, undefined, 'and still reads');

    await run(engine.removeRecords(['second'], { yes: true }));
    assert.deepEqual(there([...shared, ...own]), [false, false, false, false]);
  });

  test('a journal that does not read leaves every record, since it may name one', async () => {
    const { root, handed, engine } = stand();
    await journalled(root, 't1', { harnessFolder: handed, nativeId: S1 });
    const paths = recorded(handed, S1);
    fs.mkdirSync(path.join(root, 'tasks', 'unread.jsonl', 'inside'), { recursive: true });
    const { tasks } = await run(engine.removeRecords(['t1'], { yes: true }));
    assert.deepEqual(
      [tasks[0]?.sessions[0]?.left.map((l) => l.reason), there(paths)],
      [
        ['Unsure', 'Unsure'],
        [true, true],
      ],
    );
  });

  test('REFUSED, nothing removed: a task not settled, one unknown beside a settled one, and one whose harness still holds its session', async () => {
    const holding: RunnerOps = asyncOps({
      spawn: async () => {},
      observe: async () => new Map([['ae/held/1', { sessionId: 'x', state: 'completed' as const, held: true }]]),
      stop: async () => {},
      logs: async () => '',
    });
    const { root, handed, engine } = stand({ claude: 'claude', holding });
    await journalled(root, 't1', { harnessFolder: handed, nativeId: S1 });
    await journalled(root, 'open', { harnessFolder: handed, settled: false });
    await journalled(root, 'held', { harness: 'holding', nativeId: S2 });
    const paths = recorded(handed, S1);
    for (const [ids, reason] of [
      [['t1', 'open'], 'WrongState'],
      [['t1', 'nope'], 'UnknownTask'],
      [['t1', 'held'], 'WrongState'],
    ] as const) {
      const refused = await run(Effect.flip(engine.removeRecords(ids, { yes: true })));
      assert.ok(refused._tag === 'RecordsRefused' && refused.reason === reason && refused.taskId === ids[1], JSON.stringify(refused));
    }
    assert.deepEqual([there(paths), kinds(root, 't1').includes('records-let-go')], [[true, true], false]);
  });

  test('the runtime’s own folder and a session’s own are its to remove from, and a link in place of a session’s own is followed nowhere', async () => {
    const { root, engine } = stand();
    const runs = path.join(root, 'runs', 'claude');
    const ownOf = (id: string) => path.join(runs, `ae_${id}_1.own`, 'claude');
    for (const id of ['walled', 'linked']) {
      fs.mkdirSync(path.dirname(ownOf(id)), { recursive: true });
      ran(root, id, { sessionFolder: ownOf(id) });
    }
    await journalled(root, 'walled', { nativeId: S1 });
    await journalled(root, 'linked', { nativeId: S2 });
    const elsewhere = path.join(root, 'elsewhere');
    const outside = recorded(elsewhere, S2);
    fs.symlinkSync(elsewhere, ownOf('linked'));
    const mine = [...recorded(path.join(root, 'claude-folder'), S1), ...recorded(ownOf('walled'), S1)];
    await run(engine.removeRecords(['walled', 'linked'], { yes: true }));
    assert.deepEqual(
      [there(mine), there(outside)],
      [
        [false, false, false, false],
        [true, true],
      ],
    );
  });
});

describe('the machine user’s own folder: every call leaves what is there, and names it', () => {
  test('removeRecords, forget with records and strayRecords leave a transcript of the task’s own there, by its path and through a linked folder', async () => {
    const { root, handed, engine } = stand();
    const [mine, linked, whole] = [recorded(USERS, S1), recorded(USERS, S2, '-linked'), recorded(USERS, S3)];
    fs.mkdirSync(path.join(handed, 'projects'), { recursive: true });
    fs.symlinkSync(path.join(USERS, 'projects', '-linked'), path.join(handed, 'projects', '-linked'));
    const alias = path.join(root, 'alias');
    fs.symlinkSync(USERS, alias);
    await journalled(root, 'home', { nativeId: S1 });
    await journalled(root, 'linked', { harnessFolder: handed, nativeId: S2 });
    await journalled(root, 'whole', { harnessFolder: alias, nativeId: S3 });
    const everything = [...mine, ...linked, ...whole];
    const leftOf = (paths: string[]) => paths.map((p) => ({ path: p, reason: 'UsersOwn' }));
    const sorted = (left: readonly { path: string }[] = []) => [...left].sort((a, b) => a.path.localeCompare(b.path));

    const ids = ['home', 'linked', 'whole'];
    const report = await run(engine.removeRecords(ids, { yes: true }));
    assert.deepEqual(
      report.tasks.map((t) => sorted(t.sessions[0]?.left)),
      [mine, linked, whole].map(leftOf),
    );
    assert.deepEqual(
      report.tasks.flatMap((t) => t.sessions.flatMap((s) => s.removed)),
      [],
    );
    assert.deepEqual(
      (await run(engine.kept())).tasks.map((t) => t.sessions?.map((s) => s.place)),
      ids.map(() => ['UsersOwn']),
    );

    const strays = await run(engine.strayRecords([handed, USERS, alias], { sessions: [S1, S2, S3], yes: true }));
    assert.deepEqual(strays.left, [USERS, alias], 'a folder of the user’s is not looked in, and is said');
    assert.deepEqual(
      strays.records.flatMap((r) => [r.removed, sorted(r.left)]),
      [[], leftOf(linked)],
    );

    const forgot = await run(engine.forget(ids, { yes: true, records: true }));
    assert.deepEqual(
      forgot.tasks.map((t) => sorted(t.sessions[0]?.records?.[0]?.left)),
      [mine, linked, whole].map(leftOf),
    );
    assert.deepEqual(
      forgot.tasks.map((t) => [...(t.sessions[0]?.left ?? [])].sort()),
      [mine, linked, whole],
    );
    assert.deepEqual(
      there(everything),
      everything.map(() => true),
    );
  });

  test('Codex keeps every rollout there, so each is left and named, and none is a stray', async () => {
    const { root, handed, engine } = stand();
    const day = path.join(HOME, '.codex', 'sessions', '2026', '12', '30');
    const rollout = path.join(day, `rollout-2026-12-30T10-00-00-${S1}.jsonl`);
    fs.mkdirSync(day, { recursive: true });
    fs.writeFileSync(rollout, '');
    await journalled(root, 'cx', { harness: 'codex', nativeId: S1 });
    const { tasks } = await run(engine.removeRecords(['cx'], { yes: true }));
    assert.deepEqual(tasks[0]?.sessions[0]?.left, [{ path: rollout, reason: 'UsersOwn' }]);
    assert.deepEqual((await run(engine.strayRecords([handed, path.join(HOME, '.codex')], { yes: true }))).records, []);
    assert.equal(fs.existsSync(rollout), true);
  });

  test('a rollout Codex has compressed is there: its conversation reads empty and never as gone, before a removal leaves it and after', async () => {
    const { root, engine } = stand();
    const day = path.join(HOME, '.codex', 'sessions', '2026', '12', '30');
    const rollout = path.join(day, `rollout-2026-12-30T10-00-00-${S1}.jsonl.zst`);
    fs.mkdirSync(day, { recursive: true });
    fs.writeFileSync(rollout, '');
    await journalled(root, 'cz', { harness: 'codex', nativeId: S1 });
    const read = async () => {
      const { events, gone } = await run(engine.transcript('cz'));
      return { events, gone };
    };
    assert.deepEqual(await read(), { events: [], gone: undefined });
    const { tasks } = await run(engine.removeRecords(['cz'], { yes: true }));
    assert.deepEqual(tasks[0]?.sessions[0]?.left, [{ path: rollout, reason: 'UsersOwn' }]);
    assert.deepEqual(await read(), { events: [], gone: undefined });
    fs.rmSync(rollout);
    assert.equal((await read()).gone, 'removed');
  });

  test('a rollout in a Codex home only the run file names, one the host used before, is left and named', async () => {
    const { root, engine } = stand();
    const former = scratch('ae-records-codex-');
    const rollout = path.join(former, 'sessions', '2026', '12', '30', `rollout-2026-12-30T10-00-00-${S1}.jsonl`);
    fs.mkdirSync(path.dirname(rollout), { recursive: true });
    fs.writeFileSync(rollout, '');
    await journalled(root, 'cx', { harness: 'codex', nativeId: S1 });
    ran(root, 'cx', { harnessFolder: former, nativeId: S1 }, 'codex');
    const { tasks } = await run(engine.removeRecords(['cx'], { yes: true }));
    assert.deepEqual(tasks[0]?.sessions[0]?.left, [{ path: rollout, reason: 'Outside' }]);
    assert.equal(fs.existsSync(rollout), true);
  });
});

test('a harness with no removal says in words that it leaves whatever it keeps', async () => {
  const bare = asyncOps({ spawn: async () => {}, observe: async () => new Map(), stop: async () => {}, logs: async () => '' });
  const { root, engine } = stand({ claude: 'claude', bare });
  await journalled(root, 'b1', { harness: 'bare', nativeId: S1 });
  const { tasks } = await run(engine.removeRecords(['b1'], { yes: true }));
  assert.deepEqual([tasks[0]?.sessions, tasks[0]?.left.length], [[], 1]);
  assert.ok(tasks[0]?.left[0]?.includes('bare') && tasks[0].left[0].includes('ae/b1/1'), tasks[0]?.left[0]);
});

test('a harness that names its records and cannot remove them: each is left and named, by both removals and among the strays, counted or not', async () => {
  const file = path.join(scratch('ae-records-kept-'), 'n.jsonl');
  fs.writeFileSync(file, 'x');
  const record = { sessionId: S1, path: file, place: 'Handed' as const };
  const keeping: RunnerOps = {
    ...asyncOps({ spawn: async () => {}, observe: async () => new Map(), stop: async () => {}, logs: async () => '' }),
    kept: () => Effect.succeed({ 'ae/k1/1': { files: [], records: [record] } }),
    forget: () => Effect.succeed({ files: [], left: [file] }),
    recordsIn: () => Effect.succeed({ records: [{ ...record, folder: path.dirname(file), writtenAt: 0 }], left: [] }),
  };
  const { root, engine } = stand({ claude: 'claude', keeping });
  const strays = await run(engine.strayRecords([], { yes: true }));
  assert.deepEqual([strays.records, strays.left], [[], [file]]);
  await journalled(root, 'k1', { harness: 'keeping', nativeId: S1 });
  for (const yes of [false, true]) {
    const { tasks } = await run(engine.removeRecords(['k1'], { yes }));
    assert.deepEqual(tasks, [{ taskId: 'k1', sessions: [], left: [file] }]);
  }
  for (const yes of [false, true]) {
    const { tasks } = await run(engine.forget(['k1'], { yes, records: true }));
    assert.deepEqual(tasks[0]?.sessions, [{ name: 'ae/k1/1', files: [], left: [file], records: [] }]);
  }
  assert.equal(fs.existsSync(file), true);
});

test('forget with records counts a transcript two attempts and two tasks share as going from each, as the removal then does', async () => {
  const { root, handed, engine } = stand();
  await journalled(root, 'm1', { harnessFolder: handed, nativeId: S1, attempts: 2 });
  await journalled(root, 'm2', { harnessFolder: handed, nativeId: S1 });
  recorded(handed, S1);
  const leftBy = async (yes: boolean) =>
    (await run(engine.forget(['m1', 'm2'], { yes, records: true }))).tasks.flatMap((t) => t.sessions.map((s) => [s.name, s.left]));
  const counted = await leftBy(false);
  assert.deepEqual(counted, [
    ['ae/m1/1', []],
    ['ae/m1/2', []],
    ['ae/m2/1', []],
  ]);
  assert.deepEqual(await leftBy(true), counted);
});

test('forget with records counts them, then takes them with the journal, and without it leaves and names them', async () => {
  const { root, handed, engine } = stand();
  for (const [id, session] of [
    ['f1', S1],
    ['f2', S2],
  ] as const)
    await journalled(root, id, { harnessFolder: handed, nativeId: session });
  const [goes, stays] = [recorded(handed, S1), recorded(handed, S2)];
  const dry = (await run(engine.forget(['f1'], { records: true }))).tasks[0]?.sessions[0];
  assert.deepEqual([dry?.left, [...(dry?.records?.[0]?.removed ?? [])].sort(), there(goes)], [[], goes, [true, true]]);
  await run(engine.forget(['f1'], { yes: true, records: true }));
  const plain = (await run(engine.forget(['f2'], { yes: true }))).tasks[0]?.sessions[0];
  assert.deepEqual([[...(plain?.left ?? [])].sort(), plain?.records], [stays, undefined]);
  assert.deepEqual([there(goes), there(stays), await run(engine.list())].map((x) => JSON.stringify(x)).slice(0, 2), [
    '[false,false]',
    '[true,true]',
  ]);
  assert.deepEqual(
    fs.readdirSync(path.join(root, 'tasks')).filter((f) => f.endsWith('.jsonl')),
    [],
  );
});

describe('strayRecords: what no task names, under the folders handed and the runtime’s own alone', () => {
  test('told, then removed; one a task names, one in no folder handed and a file named by no session’s id are not', async () => {
    const { root, handed, engine } = stand();
    await journalled(root, 't1', { harnessFolder: handed, nativeId: S1 });
    const [named, stray, elsewhere] = [recorded(handed, S1), recorded(handed, S2), recorded(path.join(root, 'elsewhere'), S3)];
    const memory = path.join(handed, 'projects', '-r', 'memory');
    fs.mkdirSync(memory);
    const dry = await run(engine.strayRecords([handed]));
    assert.deepEqual(
      dry.records.map((r) => [r.harness, r.folder, r.sessionId, [...r.removed].sort(), r.left]),
      [['claude', handed, S2, stray, []]],
    );
    assert.ok(dry.records[0] && dry.records[0].bytes > 0 && Date.parse(dry.records[0].writtenAt) > 0);
    assert.deepEqual([dry.removed, there(stray)], [false, [true, true]]);
    assert.deepEqual(
      (await run(engine.strayRecords([handed], { sessions: [S1] }))).records[0]?.left.map((l) => l.tasks),
      [['t1'], ['t1']],
    );
    await run(engine.strayRecords([handed], { yes: true }));
    assert.deepEqual(
      [there(stray), there([...named, ...elsewhere, memory])],
      [
        [false, false],
        [true, true, true, true, true],
      ],
    );
    assert.deepEqual((await run(engine.strayRecords([handed], { yes: true }))).records, []);
  });

  test('one written since an attempt in flight started may be that session’s, and stays; one written before it goes', async () => {
    const { root, handed, engine } = stand();
    await journalled(root, 'open', { harnessFolder: handed, settled: false, started: '2026-12-30T10:00:00.000Z' });
    const [before, since] = [recorded(handed, S1), recorded(handed, S2)];
    const old = new Date('2026-12-30T09:00:00.000Z');
    for (const at_ of before) fs.utimesSync(at_, old, old);
    const late = new Date('2026-12-30T10:00:05.000Z');
    for (const at_ of since) fs.utimesSync(at_, late, late);
    const { records } = await run(engine.strayRecords([handed], { yes: true }));
    assert.deepEqual(
      records.find((r) => r.sessionId === S2)?.left.map((l) => l.reason),
      ['Unsure', 'Unsure'],
    );
    assert.deepEqual(
      [there(before), there(since)],
      [
        [false, false],
        [true, true],
      ],
    );
  });
});
