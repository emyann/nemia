/**
 * The accept-files add-on as a factory runs it: quick, rendered from sdlc with the add-on, started on a scratch repository and store and
 * driven pass by pass on an engine settled by hand. A file modified or removed under the factory's `acceptPaths` holds the run before
 * `land` though no closeout names it, and accepted lets it on, as is one added under `acceptAddedPaths`; a branch with no such file, or
 * that only adds one elsewhere, is not held, nor is any where the setting is empty. The gate takes an answer from whoever holds the role
 * it names alone. And the two ways across: a factory that asked about every added file (`acceptAdded`, before the major 2) goes on doing so
 * through one upgrade; and one that holds approve-candidates, which Nemia ships no more, keeps its tree and its runs on it, and one
 * upgrade puts accept-files in its place while a run already started keeps the step it froze.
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
import { Effect } from 'effect';
import { APPROVE, decisionRead, FACTORY_ADD, FACTORY_UPGRADE, OWNER, parseArgv, reconcileOnce, roleBindingPut } from 'agent-orchestrator';
import { BuiltinTemplates, factoryText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { board, commit, drivenRun, type Files, on } from './driven.ts';
import { withoutRadius } from './history.ts';
import { gitIn } from './origin.ts';
import { copyOf, filesUnder, rendered, SDLC, storeEnv, TEMPLATES } from './template.ts';

/** What implement and review sign off with in these runs: no path of the change is in either. */
const SAID = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', body: null, artifacts: [], needs: null, workedOut: [] };
const CLOSEOUTS: Record<string, object[]> = {
  implement: [{ ...SAID, plan: 'p', title: null, description: null, replies: [] }],
  review: [{ ...SAID, findings: [], read: { head: 'h', first: 'h', files: [], rules: [] }, again: false, followUp: [], approved: [] }],
};

const FIRST = { 'docs/a.md': 'a\n', 'docs/b.md': 'b\n', 'src.ts': 's\n' };

/** A run of quick in the factory `name` of `store` (`drivenRun`), with the files its gate asks about and the answer to it. */
async function started(store: string, name: string) {
  const driven = await drivenRun(store, name, { said: CLOSEOUTS });
  const { id, run } = driven;
  const owed = async () => {
    const read = await run(decisionRead(id));
    const gates = 'decision' in read && 'gateFiles' in read.decision ? (read.decision.gateFiles ?? []) : [];
    return gates.flatMap((gate) => gate.files.items.map((f) => `${f.change} ${f.path}`));
  };
  const approve = (caller = OWNER) => run(APPROVE.handler({ runId: id, step: 'accept-files', caller }));
  return { ...driven, owed, approve };
}

/** Whether `run` has come to its landing: its `land` step waits on its conditions. */
const landing = (run: Awaited<ReturnType<typeof started>>) => run.record().steps.land?.check !== undefined;

const COPY = copyOf(SDLC);
const ATTACH = ['--add-on', 'accept-files', '--set', 'acceptPaths=docs/**'];
const TREES = await rendered([
  { name: 'held', template: COPY, upgrades: [ATTACH] },
  { name: 'added', template: COPY, upgrades: [[...ATTACH, '--set', 'acceptAddedPaths=docs/pages/**']] },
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

test('a file added under acceptAddedPaths holds the run, and one added elsewhere does not', async () => {
  const run = await brought('added', { 'docs/new.md': 'n\n', 'docs/pages/new.md': 'n\n' });
  assert.deepEqual(await run.owed(), ['added docs/pages/new.md']);
  assert.equal(landing(run), false);
  assert.equal(landing(await brought('added', { 'docs/other.md': 'n\n' })), true);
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

/** The templates Nemia shipped at the newest commit whose record `is` what is looked for, said as `what` where none is. */
function shippedAt(what: string, is: (record: Readonly<Record<string, { version: string } | undefined>>) => boolean) {
  const commits = String(history('log', '--format=%H', '--', 'packages/templates/released.json'))
    .split('\n')
    .filter(Boolean);
  const found = commits.find((at) => is(JSON.parse(String(history('show', `${at}:packages/templates/released.json`)))));
  assert.ok(found, `no commit of this history ships ${what}`);
  const folder = scratch('nemia-shipped-before-');
  const untar = spawnSync('tar', ['-x', '-C', folder, '--strip-components=2'], {
    input: history('archive', found, 'packages/templates/sdlc', 'packages/templates/add-ons'),
  });
  assert.equal(untar.status, 0, String(untar.stderr));
  withoutRadius(path.join(folder, 'sdlc'));
  return folder;
}

test('a factory that asked about every added file goes on doing so through the upgrade to the major 2, and one that did not asks about none', async () => {
  const before = shippedAt('accept-files 1', (shipped) => shipped['add-ons/accept-files']?.version.startsWith('1.') ?? false);
  const first = ['--add-on', path.join(before, 'add-ons', 'accept-files'), '--set', 'acceptPaths=docs/** *.lock'];
  const now = ['--add-on', path.join(TEMPLATES, 'add-ons', 'accept-files')];
  const crossed = await rendered([
    { name: 'asked', template: copyOf(path.join(before, 'sdlc')), upgrades: [[...first, '--set', 'acceptAdded=true'], now] },
    { name: 'silent', template: copyOf(path.join(before, 'sdlc')), upgrades: [first, now] },
  ]);
  const settingsOf = (name: 'asked' | 'silent') => {
    const store = crossed[name]?.store ?? assert.fail(name);
    return (JSON.parse(factoryText(store, name) ?? '{}') as { settings: Record<string, unknown> }).settings;
  };
  const [asked, silent] = [settingsOf('asked'), settingsOf('silent')];
  assert.deepEqual([asked.acceptAddedPaths, asked.acceptAdded], ['docs/** *.lock', undefined]);
  assert.deepEqual([silent.acceptAddedPaths ?? '', silent.acceptAdded], ['', undefined]);
});

test('a factory that holds approve-candidates, shipped no more, runs on its own tree, and one upgrade puts accept-files in its place while its run in flight keeps the old step', async () => {
  const root = scratch('nemia-crossing-');
  const store = storeEnv(root).WF_ROOT ?? assert.fail('a store');
  const repo = path.join(root, 'repos', 'old');
  fs.mkdirSync(repo, { recursive: true });
  gitIn(repo, 'init', '-q', '-b', 'main');
  commit(repo, FIRST);
  const run = on(store, board().e);
  const before = shippedAt('approve-candidates', (shipped) => 'add-ons/approve-candidates' in shipped);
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
