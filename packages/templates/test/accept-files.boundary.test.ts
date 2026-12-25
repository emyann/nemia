/**
 * The accept-files add-on as a factory runs it: quick, rendered from sdlc with the add-on, started on a scratch repository and store and
 * driven pass by pass on an engine settled by hand. A file modified or removed under the factory's `acceptPaths` holds the run before
 * `land` though no closeout names it, and accepted lets it on; a branch with no such file, or that only adds one, is not held, nor is any
 * where the setting is empty. The gate takes an answer from whoever holds the role it names alone. And the way across: a factory that
 * holds approve-candidates, which Nemia ships no more, keeps its tree and its runs on it, and one upgrade puts accept-files in its place
 * while a run already started keeps the step it froze.
 *
 * What a landing does with the answers is `land.boundary.test.ts`, the gate's own walk the orchestrator's
 * (`gate-files-walk.boundary.test.ts`). The add-on taken away is read from git's history, the newest commit that shipped it: a clone
 * without history refuses here, saying so.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Stream } from 'effect';
import {
  advanceRun,
  APPROVE,
  decisionRead,
  type EngineService,
  FACTORY_ADD,
  FACTORY_UPGRADE,
  gitPlaceLayer,
  OWNER,
  parseArgv,
  reconcileOnce,
  roleBindingPut,
  runWith,
  START,
  storeConfigLayer,
  withProposalsPass,
} from 'agent-orchestrator';
import { BuiltinTemplates, factoryText, runRecord } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { gitIn } from './origin.ts';
import { copyOf, filesUnder, rendered, SDLC, storeEnv, TEMPLATES } from './template.ts';

/** What implement and review sign off with in these runs: no path of the change is in either. */
const SAID = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', body: null, artifacts: [], needs: null, workedOut: [] };
const CLOSEOUTS: Record<string, object> = {
  implement: { ...SAID, plan: 'p', title: null, description: null, replies: [] },
  review: { ...SAID, findings: [], read: { head: 'h', first: 'h', files: [], rules: [] }, again: false, approved: [] },
};

type Task = { spec: { id: string; brief: string }; phase: string; closeout?: unknown; exitCode?: number };

/** An engine that runs nothing: each task filed waits until `settle` ends it. */
function board() {
  const tasks = new Map<string, Task>();
  const view = (id: string) => {
    const t = tasks.get(id);
    return {
      id,
      phase: t?.phase ?? 'pending',
      sessionId: t ? 's' : null,
      state: {
        brief: t?.spec.brief ?? '',
        settled: t?.phase === 'succeeded' ? t.phase : null,
        stopRequested: false,
        said: [],
        attempts:
          t?.phase === 'succeeded'
            ? [{ n: 1, ended: null, nativeId: id, closeout: t.closeout, exitCode: t.exitCode ?? null, usage: null }]
            : [],
      },
    };
  };
  const e = {
    view: (id: string) => Effect.sync(() => view(id)),
    file: (spec: Task['spec']) =>
      Effect.sync(() => {
        tasks.set(spec.id, { spec, phase: 'pending' });
        return spec.id;
      }),
    stop: () => Effect.void,
    hold: () => Effect.void,
    wall: () => Effect.succeed({ kind: 'walls' }),
    ended: () => Stream.empty,
    look: () => Effect.succeed({ ended: [] }),
    logs: () => Effect.succeed(''),
    output: () => Effect.succeed(''),
    feed: () => Effect.succeed({ entries: [], cursor: 0 }),
    list: (ids?: readonly string[]) =>
      Effect.sync(() => ({ views: (ids ?? [...tasks.keys()]).filter((id) => tasks.has(id)).map(view), unreadable: [] })),
  } as unknown as Parameters<typeof runWith>[0];
  const settle = (id: string, closeout?: object) =>
    Object.assign(tasks.get(id) ?? assert.fail(id), { phase: 'succeeded', closeout, exitCode: 0 });
  return { e, tasks, settle };
}

/** Files to write by path, or null to remove. */
type Files = Readonly<Record<string, string | null>>;

/** `files` written, or removed, in `dir` and committed. */
const commit = (dir: string, files: Files) => {
  for (const [name, text] of Object.entries(files)) {
    const at = path.join(dir, name);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    if (text === null) fs.rmSync(at);
    else fs.writeFileSync(at, text);
  }
  gitIn(dir, 'add', '-A');
  gitIn(dir, 'commit', '-qm', Object.keys(files).join(' '));
};

const FIRST = { 'docs/a.md': 'a\n', 'docs/b.md': 'b\n', 'src.ts': 's\n' };

/** What a test does on the store `store`: a program run over the engine `e`, with the settings of a pass. */
const on =
  (store: string, e: Parameters<typeof runWith>[0]) =>
  <A, E, R>(program: Effect.Effect<A, E, R>) =>
    runWith(
      e,
      withProposalsPass(program).pipe(
        Effect.provide(gitPlaceLayer),
        Effect.provide(storeConfigLayer({ ...storeEnv(path.dirname(store)), WF_VERIFY_REST: '1' })),
      ) as Effect.Effect<A, E, EngineService>,
    );

/**
 * A run of quick in the factory `name` of `store`, on a branch its implement commits to, driven by hand. `settled` ends every task filed
 * well, pass after pass, until a pass files nothing more: a session's with its step's closeout.
 */
async function started(store: string, name: string) {
  const { e, tasks, settle } = board();
  const run = on(store, e);
  const { id } = (
    await run(
      START.handler({
        brief: 'change the docs',
        factory: name,
        repo: path.join(store, '..', 'repos', name),
        workflows: path.join(store, 'factories', name, 'tree', 'workflows', 'quick'),
      }),
    )
  ).run;
  const record = () => runRecord(store, id);
  const tick = () => run(advanceRun(record()));
  const filed = (step: string) => record().steps[step]?.taskId ?? null;
  const owed = async () => {
    const read = await run(decisionRead(id));
    const gates = 'decision' in read && 'gateFiles' in read.decision ? (read.decision.gateFiles ?? []) : [];
    return gates.flatMap((gate) => gate.files.items.map((f) => `${f.change} ${f.path}`));
  };
  const approve = (caller = OWNER) => run(APPROVE.handler({ runId: id, step: 'accept-files', caller }));
  const settled = async () => {
    await tick();
    for (let filing = [...tasks]; filing.some(([, t]) => t.phase === 'pending'); filing = [...tasks]) {
      for (const [taskId, t] of filing)
        if (t.phase === 'pending') settle(taskId, Object.entries(CLOSEOUTS).find(([step]) => filed(step) === taskId)?.[1]);
      await tick();
    }
  };
  await tick();
  const change = (files: Files) => commit(record().steps.implement?.workspace ?? assert.fail('implement has a workspace'), files);
  return { id, record, tick, filed, owed, approve, change, settled, tasks };
}

/** Whether `run` has come to its landing: its `land` step waits on its conditions. */
const landing = (run: Awaited<ReturnType<typeof started>>) => run.record().steps.land?.check !== undefined;

const COPY = copyOf(SDLC);
const ATTACH = ['--add-on', 'accept-files', '--set', 'acceptPaths=docs/**'];
const TREES = await rendered([
  { name: 'held', template: COPY, upgrades: [ATTACH] },
  { name: 'added', template: COPY, upgrades: [[...ATTACH, '--set', 'acceptAdded=true']] },
  { name: 'unset', template: COPY, upgrades: [['--add-on', 'accept-files']] },
]);
const STORE = TREES.held?.store ?? assert.fail('the factories were rendered');
for (const name of Object.keys(TREES)) commit(path.join(STORE, '..', 'repos', name), FIRST);

/** A run of the factory `name` whose branch made `files`, brought as far as it goes with nobody answering. */
async function brought(name: string, files: Files) {
  const run = await started(STORE, name);
  run.change(files);
  await run.settled();
  return run;
}

test('a file modified and one removed hold the run before its landing though no closeout names them, and accepted let it on', async () => {
  const run = await brought('held', { 'docs/a.md': 'a2\n', 'docs/b.md': null, 'docs/new.md': 'n\n', 'src.ts': 's2\n' });
  assert.deepEqual(await run.owed(), ['modified docs/a.md', 'removed docs/b.md'], 'the one added is not asked about');
  assert.equal(landing(run), false);
  await run.approve();
  await run.settled();
  assert.equal(landing(run), true);
});

test.each([
  ['held', 'changes no such file', { 'src.ts': 's2\n' }],
  ['held', 'only adds one', { 'docs/new.md': 'n\n' }],
  ['unset', 'changes one where the setting is empty', { 'docs/a.md': 'a2\n', 'docs/b.md': null }],
])('in the factory %s, a branch that %s is not held', async (name, _, files) => {
  assert.equal(landing(await brought(name, files)), true);
});

test('with acceptAdded, a file added holds the run too', async () => {
  const run = await brought('added', { 'docs/new.md': 'n\n' });
  assert.deepEqual(await run.owed(), ['added docs/new.md']);
  assert.equal(landing(run), false);
});

test('REFUSED: the yes of a user who holds admin and not the role, until the role is bound to them', async () => {
  const run = await brought('held', { 'docs/a.md': 'a2\n' });
  const ada = { kind: 'user' as const, name: 'ada', token: null };
  const bound = (name: string, roleRef: { kind: 'Role' | 'ClusterRole'; name: string }) =>
    on(STORE, board().e)(roleBindingPut(OWNER, 'held', name, { roleRef, subjects: [{ kind: 'User', name: 'ada' }] }));
  await bound('admins', { kind: 'ClusterRole', name: 'admin' });
  await assert.rejects(run.approve(ada), (e: { _tag?: string }) => e._tag === 'Forbidden');
  await run.settled();
  assert.equal(landing(run), false);
  await bound('file-approvers', { kind: 'Role', name: 'file-approver' });
  await run.approve(ada);
  await run.settled();
  assert.equal(landing(run), true);
});

/** The repository's root, which holds the history. */
const ROOT = path.join(TEMPLATES, '..', '..');

/** `git <args>` in the repository's root: its output. */
const history = (...args: string[]) => {
  const ran = spawnSync('git', args, { cwd: ROOT, maxBuffer: 256 * 1024 * 1024 });
  assert.equal(ran.status, 0, `${String(ran.stderr)}: this test reads git's history, so it needs a clone with all of it (fetch-depth: 0)`);
  return ran.stdout;
};

/** The templates Nemia shipped at the newest commit that still recorded approve-candidates. */
function shippedBefore() {
  const commits = String(history('log', '--format=%H', '--', 'packages/templates/released.json'))
    .split('\n')
    .filter(Boolean);
  const found = commits.find(
    (at) => 'add-ons/approve-candidates' in JSON.parse(String(history('show', `${at}:packages/templates/released.json`))),
  );
  assert.ok(found, 'no commit of this history ships approve-candidates');
  const folder = scratch('nemia-shipped-before-');
  const untar = spawnSync('tar', ['-x', '-C', folder, '--strip-components=2'], {
    input: history('archive', found, 'packages/templates/sdlc', 'packages/templates/add-ons'),
  });
  assert.equal(untar.status, 0, String(untar.stderr));
  return folder;
}

test('a factory that holds approve-candidates, shipped no more, runs on its own tree, and one upgrade puts accept-files in its place while its run in flight keeps the old step', async () => {
  const root = scratch('nemia-crossing-');
  const store = storeEnv(root).WF_ROOT ?? assert.fail('a store');
  const repo = path.join(root, 'repos', 'old');
  fs.mkdirSync(repo, { recursive: true });
  gitIn(repo, 'init', '-q', '-b', 'main');
  commit(repo, FIRST);
  const run = on(store, board().e);
  const before = shippedBefore();
  const then = <A, E, R>(program: Effect.Effect<A, E, R>) => run(Effect.provideService(program, BuiltinTemplates, before));
  const words = <I>(entry: { spec: Parameters<typeof parseArgv>[0] }, ...typed: string[]) =>
    (parseArgv(entry.spec, typed) ?? assert.fail(typed.join(' '))) as I;
  const upgrade = (...typed: string[]) => FACTORY_UPGRADE.handler(words(FACTORY_UPGRADE, 'old', ...typed));
  const planned = async (over: typeof run, ...typed: string[]) => {
    const plan = await over(upgrade(...typed, '--dry-run'));
    assert.ok('addOns' in plan && 'next' in plan);
    await over(upgrade(...typed, '--plan', (plan.next as { digest: string }).digest));
    await over(reconcileOnce());
    return plan;
  };
  await then(FACTORY_ADD.handler(words(FACTORY_ADD, 'old', '--template', 'sdlc', '--volume', `${repo}:rw`, '--no-trust')));
  await then(reconcileOnce());
  await planned(then, '--add-on', 'approve-candidates', '--set', 'approveCommand=node x.ts');

  const tree = path.join(store, 'factories', 'old', 'tree');
  const held = filesUnder(tree);
  assert.ok(held.includes('workflows/carried/approve.ts'));
  await run(reconcileOnce());
  assert.deepEqual(filesUnder(tree), held, 'the add-on shipped no more, the tree stays');
  const flight = await started(store, 'old');
  flight.change({ 'docs/a.md': 'a2\n' });

  const [, to] = /^ {2}version: (\S+)$/m.exec(fs.readFileSync(path.join(SDLC, 'nemia.yaml'), 'utf8')) ?? assert.fail('a version');
  const plan = await planned(run, '--to', to ?? '', '--detach', 'approve-candidates', '--add-on', 'local-landing', ...ATTACH);
  assert.deepEqual(
    plan.addOns?.map(({ name, to: at }) => [name, at === undefined ? 'detached' : 'attached']),
    [
      ['local-landing', 'attached'],
      ['accept-files', 'attached'],
      ['approve-candidates', 'detached'],
    ],
  );
  const addOns = (JSON.parse(factoryText(store, 'old') ?? '{}') as { template: { addOns: { name: string }[] } }).template.addOns;
  assert.deepEqual(
    addOns.map((one) => one.name),
    ['local-landing', 'accept-files'],
  );
  const now = filesUnder(tree);
  assert.ok(!now.includes('workflows/carried/approve.ts'));
  assert.ok(now.some((file) => file.endsWith('quick/accept-files.md')));

  await flight.settled();
  assert.deepEqual(
    [flight.filed('approve-candidates') !== null, flight.record().steps['accept-files'], landing(flight)],
    [true, undefined, true],
  );
  const next = await started(store, 'old');
  next.change({ 'docs/a.md': 'a3\n' });
  await next.settled();
  assert.deepEqual([await next.owed(), landing(next)], [['modified docs/a.md'], false]);
});
