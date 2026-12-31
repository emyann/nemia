/**
 * The board's list of the runs, the RunList asked by a field (`GET /api/runs?fieldSelector=status.state…`, `status.outcome…` or
 * `status.owes=<duty>`): the runs
 * not finished by name and the finished newest first by when their work stopped, those of one outcome too, a page at a time by their own
 * token, each kept to its namespace; a plain list carries no frame; a selector that is none is a 422; and the three reads it replaced are
 * gone, 404.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { RunList } from 'objects';
import { Effect, Layer } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantDuties, plantRun, plantRunStatus, RunId, runDoorAt, runStatusText, testPlace } from 'agent-orchestrator/testing';
import { tickRun, withProposalsPass } from 'agent-orchestrator';
import { appOf, liveOf } from '../app.ts';
import { Engine } from '../store.ts';
import { passed } from '../../test/passed.ts';
import { linesOf } from '../../test/run-reads.ts';
import { appOver, beforeEachTest, eachTest, engineFor, runOver } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));
const runWith = runOver(() => stand().layer);

/** An instant `m` minutes into the fixtures' hour. */
const at = (m: number) => new Date(Date.UTC(2026, 9, 4, 10, m)).toISOString();

const DONE = { outcome: 'done', summary: 'Wrote it.', needs: null, artifacts: [] };
const BLOCKED = { outcome: 'blocked', summary: 'Could not.', needs: 'a key', artifacts: [] };

/** A task on the engine, at work from `from`, and signed `closeout` at `to` where one is given. */
function journalled(taskId: string, from: string, end?: { to: string; closeout: typeof DONE | typeof BLOCKED }) {
  Effect.runSync(engine().file({ id: taskId, brief: 'Write it.', cwd: root, harness: 'codex' }));
  const begun = { startedAt: from, spawnedAt: from };
  if (!end) standIn().settle(taskId, 'working', begun);
  else
    standIn().settle(taskId, end.closeout.outcome === 'done' ? 'succeeded' : 'failed', {
      ...begun,
      endedAt: end.to,
      exitCode: 0,
      closeout: end.closeout,
    });
}

/** A folder run of one step, created at `created`, of `factory` where one is named, its workflow the store's folder `workflow`. */
function aRun(id: string, created: string, factory?: string, workflow = 'no-such-workflow') {
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', id, 'work'),
      brief: `List ${id}.`,
      createdAt: created,
      workflowDir: path.join(root, workflow),
      stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
      steps: { write: { taskId: `${id}-write` } },
      ...(factory ? { factory } : {}),
    }),
  );
}

/** A run whose step signed off done at minute `to`: finished. */
const finished = (id: string, created: number, to: number, factory?: string, workflow?: string) => {
  journalled(`${id}-write`, at(created), { to: at(to), closeout: DONE });
  aRun(id, at(created), factory, workflow);
};

beforeEachTest(() => {
  finished('l-first', 0, 50, 'acme', 'workflows/notes');
  finished('l-second', 5, 20);
  finished('l-third', 10, 30, 'acme');
  finished('l-fourth', 15, 40);
  finished('l-fifth', 16, 45, 'beta');
  journalled('l-asks-write', at(20), { to: at(25), closeout: BLOCKED });
  aRun('l-asks', at(20), 'acme');
  journalled('l-moves-write', at(30));
  aRun('l-moves', at(30));
});

const read = async <T>(address: string) => {
  const res = await app().request(address);
  assert.equal(res.status, 200, `${address}: ${await res.clone().text()}`);
  return (await res.json()) as T;
};

/** The names of a list's runs, in its order. */
const namesOf = (list: RunList) => list.items.map((item) => item.metadata.name);

test('the runs not finished by name, and the finished newest first, each with the frame and the counts of the whole namespace', async () => {
  const open = await read<RunList>('/api/runs?fieldSelector=status.state!%3Dfinished');
  assert.deepEqual(namesOf(open), ['l-asks', 'l-moves']);
  assert.deepEqual(open.metadata.counts, { waiting: 1, inFlight: 1, onParts: 0, finished: 5 });
  assert.deepEqual(
    open.items.map((item) => item.status.state),
    ['waiting', 'inFlight'],
  );
  const done = await read<RunList>('/api/runs?fieldSelector=status.state%3Dfinished');
  assert.deepEqual(namesOf(done), ['l-first', 'l-fifth', 'l-fourth', 'l-third', 'l-second']);
  assert.deepEqual(
    done.items.map((item) => [item.status.finishedAt, item.status.outcome]),
    [at(50), at(45), at(40), at(30), at(20)].map((when) => [when, 'succeeded']),
  );
  const plain = await read<RunList>('/api/runs');
  assert.equal('counts' in plain.metadata, false, 'a plain list carries no counts');
  assert.ok(
    plain.items.every((item) => !('state' in item.status)),
    'nor any frame key',
  );
});

test("each finished run of a list asked by a field says where its workflow's page is, as its lines do; an open run and a plain list say none", async () => {
  const done = await read<RunList>('/api/runs?fieldSelector=status.state%3Dfinished');
  const pages = done.items.map((item) => [item.metadata.name, item.status.workflowPage]);
  assert.deepEqual(pages, [
    ['l-first', { from: 'user', workflow: 'notes', factory: 'acme', repo: null }],
    ['l-fifth', null],
    ['l-fourth', null],
    ['l-third', null],
    ['l-second', null],
  ]);
  const lines = await Promise.all(namesOf(done).map(async (name) => [name, (await linesOf(app(), name)).workflowPage]));
  assert.deepEqual(pages, lines);
  for (const address of ['/api/runs?fieldSelector=status.state!%3Dfinished', '/api/runs'])
    assert.ok(
      (await read<RunList>(address)).items.every((item) => !('workflowPage' in item.status)),
      address,
    );
});

test('the finished runs of one outcome, newest first, with the frame and the counts of the whole namespace', async () => {
  const succeeded = await read<RunList>('/api/runs?fieldSelector=status.outcome%3Dsucceeded');
  assert.deepEqual(namesOf(succeeded), ['l-first', 'l-fifth', 'l-fourth', 'l-third', 'l-second']);
  assert.deepEqual(succeeded.metadata.counts, { waiting: 1, inFlight: 1, onParts: 0, finished: 5 });
  assert.deepEqual(namesOf(await read<RunList>('/api/runs?fieldSelector=status.outcome%3Dundecided')), []);
  assert.deepEqual(
    namesOf(await read<RunList>('/api/runs?fieldSelector=status.outcome!%3Dsucceeded')),
    ['l-asks', 'l-moves'],
    'every other run, those not finished among them',
  );
});

test('a finished list of two a page gives a continue whose follow gives the next two, newest first', async () => {
  const first = await read<RunList>('/api/runs?fieldSelector=status.state%3Dfinished&limit=2');
  assert.deepEqual(namesOf(first), ['l-first', 'l-fifth']);
  const token = first.metadata.continue;
  assert.ok(token);
  const next = await read<RunList>(`/api/runs?fieldSelector=status.state%3Dfinished&limit=2&continue=${encodeURIComponent(token)}`);
  assert.deepEqual(namesOf(next), ['l-fourth', 'l-third']);
  assert.equal(next.metadata.remainingItemCount, 1);
});

test("a namespace's list by state keeps its factory's runs, and default those whose record names none", async () => {
  const acme = await read<RunList>('/api/namespaces/acme/runs?fieldSelector=status.state!%3Dfinished');
  assert.deepEqual(namesOf(acme), ['l-asks']);
  assert.deepEqual(acme.metadata.counts, { waiting: 1, inFlight: 0, onParts: 0, finished: 2 });
  const plain = await read<RunList>('/api/namespaces/default/runs?fieldSelector=status.state!%3Dfinished');
  assert.deepEqual(namesOf(plain), ['l-moves']);
  assert.deepEqual(plain.metadata.counts, { waiting: 0, inFlight: 1, onParts: 0, finished: 2 });
});

test('the runs that owe a duty are asked by its name, each saying what it owes; one that was not asked, or has done it, is not among them', async () => {
  for (const id of ['l-moves', 'l-asks', 'l-first'])
    plantDuties(root, id, [{ name: 'preview-gone', phase: 'teardown', program: 'preview' }]);
  assert.deepEqual(namesOf(await read<RunList>('/api/runs?fieldSelector=status.owes%3Dpreview-gone')), []);
  for (const id of ['l-moves', 'l-first']) await runDoorAt(root, (door) => door.duties.ask(RunId.read(id), 'teardown', null));
  const owing = await read<RunList>('/api/runs?fieldSelector=status.owes%3Dpreview-gone');
  assert.deepEqual(
    owing.items.map((item) => [item.metadata.name, item.status.owes]),
    [
      ['l-first', ['preview-gone']],
      ['l-moves', ['preview-gone']],
    ],
  );
  const answer = { status: 'True', message: '', at: at(55), by: 'preview' } as const;
  await runDoorAt(root, (door) =>
    door.duties.answer(RunId.read('l-first'), 'preview-gone', { writer: { person: false, holds: true }, tried: 1 }, answer),
  );
  assert.deepEqual(namesOf(await read<RunList>('/api/runs?fieldSelector=status.owes%3Dpreview-gone')), ['l-moves']);
  assert.ok(!namesOf(await read<RunList>('/api/runs?fieldSelector=status.owes!%3Dpreview-gone')).includes('l-moves'));
});

test('REFUSED 422: a fieldSelector that is none of the forms, and a token of the other order', async () => {
  for (const query of [
    'fieldSelector=spec.repo%3Dx',
    'fieldSelector=status.state%3Ddone',
    'fieldSelector=status.outcome%3Ddone',
    'fieldSelector=status.owes%3Dpreview-gone,status.owes%3Ddatabase',
    'fieldSelector=status.state%3Dwaiting,status.state%3DinFlight',
  ]) {
    const res = await app().request(`/api/runs?${query}`);
    assert.equal(res.status, 422, query);
  }
  const named = await read<RunList>('/api/runs?limit=1');
  const res = await app().request(
    `/api/runs?fieldSelector=status.state%3Dfinished&continue=${encodeURIComponent(named.metadata.continue ?? '')}`,
  );
  assert.equal(res.status, 422, 'a name-order token on the finished order');
});

/**
 * An app over the stand-ins that takes the controller's pass once, now, and never again before a read: the status records it wrote are
 * then served as they are, as the daemon serves a finished run's, which no pass writes again.
 */
const appPassedOnce = async () => {
  const { app, runtime } = appOf(Layer.mergeAll(liveOf(), Engine.over(standIn().layer), stand().layer));
  await passed(runtime);
  return app;
};

/**
 * The status the controller recorded of run `id`, as an earlier version wrote it: `edit` handed its first step, which it changes in place.
 * Returns the name of a key of that step whose value is null, which a writer before that key was added to the Run left out.
 */
const recordedEarlier = (id: string, edit: (step: Record<string, unknown>, nullKey: string) => void) => {
  const recorded = JSON.parse(runStatusText(root, id) ?? 'null') as { status: { steps: Record<string, unknown>[] } };
  const [step] = recorded.status.steps;
  assert.ok(step, `${id} has a step in its recorded status`);
  const nullKey = Object.keys(step).find((key) => step[key] === null);
  assert.ok(nullKey, `${id}'s first step holds a key whose value is null`);
  edit(step, nullKey);
  plantRunStatus(root, id, JSON.stringify(recorded));
  return nullKey;
};

test('a finished run whose recorded status lacks a nullable key the Run gained since is listed with that key null, and the page answers 200', async () => {
  const app = await appPassedOnce();
  const key = recordedEarlier('l-fourth', (step, nullKey) => {
    delete step[nullKey];
  });
  for (const address of ['/api/runs?fieldSelector=status.state%3Dfinished&limit=9', '/api/runs?limit=9']) {
    const res = await app.request(address);
    assert.equal(res.status, 200, `${address} answers its page`);
    const list = (await res.json()) as RunList;
    const fourth = list.items.find((item) => item.metadata.name === 'l-fourth');
    assert.ok(fourth, `${address} lists the run whose record was written before the key`);
    assert.equal((fourth.status.steps[0] as unknown as Record<string, unknown>)[key], null, `${key} is served null`);
    assert.equal(list.unjudged, undefined, 'and no run is left unjudged');
  }
});

test('a finished run whose recorded status was written before a run had a teardown is listed, its teardown said off its row', async () => {
  const app = await appPassedOnce();
  const recorded = JSON.parse(runStatusText(root, 'l-fourth') ?? 'null') as { status: Record<string, unknown> };
  assert.equal(recorded.status.teardown, null, "the recorded status says none: where a teardown stands is the row's");
  delete recorded.status.teardown;
  plantRunStatus(root, 'l-fourth', JSON.stringify(recorded));
  for (const address of ['/api/runs?fieldSelector=status.state%3Dfinished&limit=9', '/api/runs?limit=9']) {
    const res = await app.request(address);
    assert.equal(res.status, 200, `${address} answers its page`);
    const list = (await res.json()) as RunList;
    const fourth = list.items.find((item) => item.metadata.name === 'l-fourth');
    const { state, duties } = fourth?.status.teardown ?? {};
    assert.deepEqual(
      [state, duties?.map((duty) => [duty.name, duty.holder, duty.state])],
      ['waiting', [['work', 'nemia', 'pending']]],
      address,
    );
    assert.equal(list.unjudged, undefined, 'and no run is left unjudged');
  }
});

test('a finished run recorded before a list was added to the Run, as every run finished before `setup`, is listed with that list empty', async () => {
  const app = await appPassedOnce();
  const recorded = JSON.parse(runStatusText(root, 'l-fourth') ?? 'null') as { status: Record<string, unknown> };
  assert.ok(Array.isArray(recorded.status['setup']), 'this version records the list');
  delete recorded.status['setup'];
  plantRunStatus(root, 'l-fourth', JSON.stringify(recorded));
  const res = await app.request('/api/runs?fieldSelector=status.state%3Dfinished&limit=9');
  const list = (await res.json()) as RunList;
  const fourth = list.items.find((item) => item.metadata.name === 'l-fourth');
  assert.deepEqual(fourth?.status.setup, []);
  assert.equal(list.unjudged, undefined, 'and no run is left unjudged');
});

test('a run whose recorded status does not fit the Run even so — a key of another type, or a key lacked that the Run takes no null for — is named under unjudged, with its state, and the page still answers 200', async () => {
  const unfitting: [string, (step: Record<string, unknown>) => void][] = [
    [
      'a key of another type',
      (step) => {
        step['name'] = 42;
      },
    ],
    [
      'a key lacked that the Run takes no null for',
      (step) => {
        delete step['name'];
      },
    ],
  ];
  for (const [why, edit] of unfitting) {
    const app = await appPassedOnce();
    recordedEarlier('l-fourth', edit);
    const res = await app.request('/api/runs?fieldSelector=status.state%3Dfinished&limit=9');
    assert.equal(res.status, 200, `${why}: one run that does not fit never fails the page`);
    const list = (await res.json()) as RunList;
    assert.deepEqual(namesOf(list), ['l-first', 'l-fifth', 'l-third', 'l-second'], why);
    assert.deepEqual(
      list.unjudged?.map(({ name, state }) => ({ name, state })),
      [{ name: 'l-fourth', state: 'finished' }],
      why,
    );
    assert.ok(list.unjudged?.[0]?.error.includes('status.steps.0.name'), `${why}: its error names where the record does not fit`);
  }
});

test('the three reads the RunList replaced are gone', async () => {
  for (const address of ['/api/runs-summaries', '/api/runs-open', '/api/runs-finished']) {
    const res = await app().request(address);
    assert.equal(res.status, 404, address);
  }
});

test('a session at work says what it holds of the machine on the lists and its run, never on a run finished nor in the recorded status', async () => {
  const told = { memoryBytes: 3 * 1024 ** 3, cpuSeconds: 42.5, at: at(31) };
  const held = { ...told, tasks: ['l-moves-write'] };
  standIn().settle('l-moves-write', 'working', { inUse: told });
  const inUseIn = (list: RunList) =>
    list.items.flatMap((item) => item.status.steps.flatMap((step) => (step.inUse ? [[item.metadata.name, step.inUse]] : [])));
  assert.deepEqual(inUseIn(await read<RunList>('/api/runs?fieldSelector=status.state!%3Dfinished')), [['l-moves', held]]);
  assert.deepEqual(inUseIn(await read<RunList>('/api/runs')), [['l-moves', held]]);
  const run = await read<RunList['items'][number]>('/api/runs/l-moves');
  assert.deepEqual(run.status.steps[0]?.inUse, held);
  const keyed = await read<{ answer: { status: unknown } }>('/api/runs/l-moves?keys=status.steps.inUse');
  assert.deepEqual(keyed.answer.status, { steps: [{ name: 'write', inUse: held }] }, 'and that key alone is answered where it is asked');
  assert.doesNotMatch(runStatusText(root, 'l-moves') ?? assert.fail('its status is recorded'), /inUse"/, 'and the store holds none of it');
});

test('a session in no scope of its own says nothing of the machine, and one figure not told is null', async () => {
  const step = async () => (await read<RunList['items'][number]>('/api/runs/l-moves')).status.steps[0];
  assert.equal('inUse' in ((await step()) ?? assert.fail('its step')), false);
  standIn().settle('l-moves-write', 'working', { inUse: { memoryBytes: 1024, at: at(31) } });
  assert.deepEqual((await step())?.inUse, { memoryBytes: 1024, cpuSeconds: null, at: at(31), tasks: ['l-moves-write'] });
});

/** A folder run of one step signed off done, under the `checks` it declares, each named on the record by its task, filed or not. */
const checked = (id: string, checks: readonly object[], tasks: Readonly<Record<string, string>>) => {
  journalled(`${id}-write`, at(30), { to: at(31), closeout: DONE });
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', id, 'work'),
      brief: `List ${id}.`,
      createdAt: at(30),
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder', checks }]),
      steps: { write: { taskId: `${id}-write`, check: { taskId: `${id}-suite`, tasks } } },
    }),
  );
};

/** A check's task on the engine, filed and not begun. */
const checkTask = (id: string) => Effect.runSync(engine().file({ id, brief: 'npm test', cwd: root, harness: 'check' }));

const SUITE = { name: 'suite', run: 'npm test', after: [] };
const CI = { name: 'ci', condition: 'ci-green', after: [] };

test("a step under its checks says what they are on: a command that runs here, one that has yet to start, or a condition another writes, and a running check's memory is on its row", async () => {
  checkTask('l-runs-suite');
  standIn().settle('l-runs-suite', 'working', { startedAt: at(32), inUse: { memoryBytes: 5 * 1024 ** 2, cpuSeconds: 3, at: at(33) } });
  checked('l-runs', [SUITE, CI], { suite: 'l-runs-suite', ci: 'l-runs-ci' });
  checkTask('l-starts-suite');
  checked('l-starts', [SUITE, CI], { suite: 'l-starts-suite', ci: 'l-starts-ci' });
  checkTask('l-waits-suite');
  standIn().settle('l-waits-suite', 'succeeded', { startedAt: at(32), endedAt: at(33), exitCode: 0 });
  checked('l-waits', [SUITE, { ...CI, after: ['suite'] }], { suite: 'l-waits-suite', ci: 'l-waits-ci' });
  const said = async () => {
    const steps = (await read<RunList>('/api/runs')).items.flatMap((item) =>
      item.status.steps.map((s) => [item.metadata.name, s] as const),
    );
    return Object.fromEntries(steps.map(([name, s]) => [name, { reason: s.reason, checking: s.checking, inUse: s.inUse }]));
  };
  const first = await said();
  const held = { memoryBytes: 5 * 1024 ** 2, cpuSeconds: 3, at: at(33), tasks: ['l-runs-suite'] };
  assert.deepEqual(first['l-runs'], { reason: 'Checking', checking: 'command', inUse: held });
  assert.deepEqual(first['l-starts'], { reason: 'Checking', checking: 'start', inUse: undefined });
  assert.deepEqual(first['l-waits'], { reason: 'Checking', checking: 'condition', inUse: undefined });
  assert.equal(first['l-moves']?.checking, undefined, 'a session at work is under no check');
  standIn().settle('l-starts-suite', 'working', { startedAt: at(34) });
  assert.equal((await said())['l-starts']?.checking, 'command', 'and it moves with the task, with no other write');
});

/** The run `l-splits`, whose split started a run for each part of `runs` and whose join, not read by a pass yet, waits for them. */
const joining = (runs: readonly { readonly part: string; readonly run: string }[]) => {
  const node = (name: string, after: readonly string[], keys: object) => ({ name, after, body: '', workspace: 'folder', ...keys });
  plantRun(
    root,
    'l-splits',
    JSON.stringify({
      id: 'l-splits',
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', 'l-splits', 'work'),
      brief: 'List l-splits.',
      createdAt: at(29),
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [
        node('ship', [], { kind: 'workflow', workflow: 'deliver' }),
        node('gather', ['ship'], { kind: 'join' }),
      ]),
      steps: { ship: { taskId: null, sent: { runs: runs.map((one) => ({ ...one, at: at(30) })) } }, gather: { taskId: null } },
    }),
  );
};

test("a join says what each part's run is on: work while a session or a check's command of it runs here, a condition once that is all that is left", async (t) => {
  t.onTestFinished(() => {
    process.env.WF_MAX_RUNS = 'set-it-in-the-test';
    process.env.WF_MAX_CONCURRENT = 'set-it-in-the-test';
  });
  process.env.WF_MAX_RUNS = '0';
  process.env.WF_MAX_CONCURRENT = '1';
  checkTask('l-runs-suite');
  standIn().settle('l-runs-suite', 'working', { startedAt: at(32) });
  checked('l-runs', [SUITE, CI], { suite: 'l-runs-suite', ci: 'l-runs-ci' });
  checkTask('l-waits-suite');
  standIn().settle('l-waits-suite', 'succeeded', { startedAt: at(32), endedAt: at(33), exitCode: 0 });
  checked('l-waits', [SUITE, { ...CI, after: ['suite'] }], { suite: 'l-waits-suite', ci: 'l-waits-ci' });
  joining(['l-moves', 'l-runs', 'l-waits', 'l-first'].map((run) => ({ part: run.slice(2), run })));
  const quiet = { tasks: 0, actions: 0, running: {}, views: [], refused: [], unreadable: [], unobserved: [] };
  const pass = () =>
    runWith(
      Object.assign(engine(), { tick: () => Effect.succeed(quiet) as never, tallied: undefined }),
      withProposalsPass(tickRun({ repo: root })),
    );
  const on = async () => {
    await pass();
    await pass();
    const run = await read<RunList['items'][number]>('/api/runs/l-splits');
    const join = run.status.steps.find((step) => step.name === 'gather')?.join ?? assert.fail('its join is served');
    return Object.fromEntries(join.parts.map((part) => [part.part, part.on]));
  };
  assert.deepEqual(await on(), { moves: 'work', runs: 'work', waits: 'condition', first: null });
  standIn().settle('l-runs-suite', 'succeeded', { startedAt: at(32), endedAt: at(34), exitCode: 0 });
  assert.equal((await on())['runs'], 'condition', 'its command over, only the condition is left');
});
