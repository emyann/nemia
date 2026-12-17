/**
 * A need's fix, started by the server (`startFix`) and read back (`fixOf`, `followFix`), on the runtime's stand-in (`testEngine`) and the
 * test place given a need of its own and a repository need: a place's fix is filed as a command task in the store's folder, the tools
 * folder first on its PATH, each answer as its variable; a harness's install is found by its name alone and filed, and its typed sign-in
 * refused (`Invalid`); the store's own `tools` need is found by its name and filed in the store's folder (its command, run, in
 * `src/release/nemia-link.boundary.test.ts`); an answer left out, a need no place declares and a fix of a workflow of a
 * factory whose places are not trusted are refused, nothing filed; a repository need named by its factory alone is filed in that
 * factory's repository once its places are trusted, and refused, naming the trust, before; a workflow's own need of `scope: repository`
 * is filed in its factory's repository with the workflow's folders, where one with no scope is filed in the store's, and refused for a
 * factory with no repository (`ownRepository`, which the store's files never hold); and the fix's
 * phase, output and exit code are read off its task as it settles. The test's store is its own, at `ROOT`, given as `ENV`, and the
 * harness's trust file a folder of its own, so no place is trusted until a test trusts it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Stream } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import type { Need } from 'objects';
import { testPlace } from '../../place/memory/index.ts';
import { declared } from '../../place/memory/place.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { engineOf, runWith, type EngineService } from '../runtime-client.ts';
import { PlaceService } from '../place/place.store.ts';
import { createFactoryAt } from '../../testing.ts';
import { toolsDir, type StoreRoot } from '../config/root.store.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { trustPlaces } from '../trust/trust.verb.ts';
import { DEFAULT_HARNESS } from 'agent-runtime/vocabulary';
import { signInNeedOf } from './harness.ts';
import { answerVariable, FIX_DEADLINE_SECONDS, fixOf, followFix, lastInstallsOf, ownRepository, startFix } from './fix.verb.ts';
import { readFixRecord, writeFixRecord } from './fix.store.ts';
import { declaredHarnessNeeds } from './needs.verb.ts';
import { toolsNeed } from '../release/nemia-link.store.ts';
import type { Env } from '../config/config.store.ts';

const ROOT = scratch('wf-fix-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
process.env.CLAUDE_CONFIG_DIR = scratch('wf-fix-harness-');

/** The place need the test place declares here: an identity, asked of the person, fixed by a command that writes it. */
const IDENTITY: Need = {
  name: 'identity',
  message: 'an identity is set',
  check: 'exit 1',
  fixes: [
    {
      command: 'echo "$NEMIA_ANSWER_NAME <$NEMIA_ANSWER_EMAIL>"',
      message: 'set it',
      asks: [
        { name: 'name', message: 'your name' },
        { name: 'email', message: 'your email' },
      ],
    },
  ],
};

/** The repository need the test place declares here: a toolchain, checked and fixed in each factory's repository. */
const TOOLCHAIN: Need = {
  name: 'toolchain',
  message: 'the toolchain is installed',
  check: 'exit 1',
  scope: 'repository',
  fixes: [{ command: 'echo installed', message: 'install it' }],
};

/** What the programs here ask. */
type Needs = PlaceService | StoreRoot | EngineService;

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
/** `program` over this test's engine and the test place, declaring `IDENTITY`. */
const run = <A, E>(program: Effect.Effect<A, E, Needs>) =>
  runOver(
    runWith,
    () => PlaceService.layer({ ...stand().place, declared: { ...declared, needs: [IDENTITY, TOOLCHAIN] } }),
    ENV,
  )(engineOf(engine().layer), program);

/** The first cause a refusal's details give: why, and the key it is about. */
const causeOf = (refusal: { details?: unknown }) =>
  (refusal.details as { causes?: { reason: string; field?: string }[] } | undefined)?.causes?.[0];

/** What `program` was refused with, which must be a refusal. */
const refusedBy = async (program: Effect.Effect<unknown, unknown, Needs>) => {
  try {
    await run(program);
  } catch (err) {
    return err;
  }
  assert.fail('the program was not refused');
};

test("a place's fix is filed as a command task with the tools folder on its PATH and each answer, and read back as it settles", async () => {
  const fix = await run(startFix({ need: 'identity', answers: { name: 'Lin', email: 'lin@example.com' } }));
  assert.equal(fix.phase, 'pending');
  const filed = engine().tasks.get(fix.id)?.spec;
  assert.ok(filed);
  assert.equal(filed.harness, 'command');
  assert.equal(filed.cwd, ROOT);
  const env = (filed.config as { env: Record<string, string> }).env;
  assert.equal(env.PATH?.split(path.delimiter)[0], path.join(toolsDir(ROOT), 'bin'));
  assert.equal(env.NEMIA_TOOLS, toolsDir(ROOT));
  assert.equal(env[answerVariable('name')], 'Lin');
  assert.equal(env[answerVariable('email')], 'lin@example.com');

  engine().settle(fix.id, 'working');
  assert.equal((await run(fixOf(fix.id))).phase, 'running');
  engine().settle(fix.id, 'succeeded', { exitCode: 0, printed: { stdout: 'Lin <lin@example.com>\n' } });
  const ended = await run(fixOf(fix.id));
  assert.equal(ended.phase, 'succeeded');
  assert.equal(ended.exitCode, 0);
  assert.equal(ended.output, 'Lin <lin@example.com>\n');

  const followed = await run(Effect.flatMap(followFix(fix.id, 1), (s) => Stream.runCollect(s)));
  assert.deepEqual(
    followed.map((f) => f.kind),
    ['output', 'ended'],
  );
});

test('a fix is refused, nothing filed, where an answer is left out, no place declares the need, or no fix was started', async () => {
  const left = await refusedBy(startFix({ need: 'identity', answers: { name: 'Lin' } }));
  assert.ok(left instanceof Invalid);
  assert.equal(left.exitCode, 2);
  assert.equal(causeOf(left)?.reason, 'FieldValueInvalid');
  const none = await refusedBy(startFix({ need: 'nothing' }));
  assert.ok(none instanceof NotFound);
  assert.deepEqual(causeOf(none), { reason: 'FieldValueNotFound', field: 'need' });
  const index = await refusedBy(startFix({ need: 'identity', index: 3, answers: { name: 'Lin', email: 'a@b' } }));
  assert.ok(index instanceof Invalid);
  assert.deepEqual(causeOf(index), { reason: 'FieldValueInvalid', field: 'index' });
  const halfNamed = await refusedBy(startFix({ need: 'identity', factory: 'acme' }));
  assert.ok(halfNamed instanceof Invalid);
  assert.deepEqual(causeOf(halfNamed), { reason: 'FieldValueNotFound', field: 'need' });
  assert.ok((await refusedBy(fixOf('fix-none'))) instanceof NotFound);
  assert.deepEqual(engine().filings, []);
});

test("a workflow's fix of a factory whose places are not trusted is refused, naming the trust, and nothing is filed", async () => {
  const repo = scratch('wf-fix-repo-');
  stand().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'dev');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'WORKFLOW.md'),
    '---\ndescription: A test workflow.\nneeds:\n  - name: tool\n    message: the tool\n    check: exit 1\n    fixes:\n      - command: echo installed\n        message: install it\n---\n',
  );
  createFactoryAt(ROOT, { name: 'acme', volumes: [{ path: repo, readOnly: false }], workflows: ['dev'], hires: {}, schedules: {} });
  const refused = await refusedBy(startFix({ need: 'tool', factory: 'acme', workflow: 'dev' }));
  assert.ok(refused instanceof Invalid);
  assert.deepEqual(refused.details, { kind: 'Factory', name: 'acme', causes: [{ reason: 'Untrusted' }] });
  assert.deepEqual(engine().filings, []);
});

test("a harness's install is found by its name and filed; a fix a person types is refused, naming it, and nothing is filed", async () => {
  const typed = await refusedBy(startFix({ need: signInNeedOf(DEFAULT_HARNESS) }));
  assert.ok(typed instanceof Invalid);
  assert.equal(typed.exitCode, 2);
  assert.deepEqual(engine().filings, []);
  const fix = await run(startFix({ need: DEFAULT_HARNESS }));
  assert.equal(engine().tasks.get(fix.id)?.spec.harness, 'command');
  assert.equal(engine().tasks.get(fix.id)?.spec.cwd, ROOT);
});

test('a start of a fix still pending or running gives back that fix and files nothing; once it settled a start files a new one; a stale record with no task does not stand in', async () => {
  fs.rmSync(path.join(ROOT, 'fixes'), { recursive: true, force: true });
  const first = await run(startFix({ need: DEFAULT_HARNESS }));
  const filed = () => engine().filings.length;
  const before = filed();
  assert.equal((await run(startFix({ need: DEFAULT_HARNESS }))).id, first.id);
  engine().settle(first.id, 'working');
  assert.equal((await run(startFix({ need: DEFAULT_HARNESS }))).id, first.id);
  assert.equal(filed(), before, 'nothing was filed by either');
  engine().settle(first.id, 'failed', { exitCode: 1 });
  const next = await run(startFix({ need: DEFAULT_HARNESS }));
  assert.notEqual(next.id, first.id);
  assert.equal(filed(), before + 1);

  const record = path.join(ROOT, 'fixes', `${next.id}.json`);
  const old = new Date(Date.now() - 3 * FIX_DEADLINE_SECONDS * 1000).toISOString();
  fs.writeFileSync(record, JSON.stringify({ ...JSON.parse(fs.readFileSync(record, 'utf8')), startedAt: old, taskId: 'gone' }));
  const after = await run(startFix({ need: DEFAULT_HARNESS }));
  assert.notEqual(after.id, next.id, 'a record past its deadlines with no task is no fix at work');
});

/** A fix record that was never filed: the engine holds no task under its id, as after a start that died, or a task forgotten. */
const lostRecord = () => {
  fs.rmSync(path.join(ROOT, 'fixes'), { recursive: true, force: true });
  const record = { id: 'fix-lost', need: DEFAULT_HARNESS, index: 0, taskId: 'fix-lost', startedAt: new Date().toISOString() };
  writeFixRecord(ROOT, record);
  return record;
};

test('a fix whose task the engine holds no filing of is no fix: read by id and followed it is refused, naming how to start it again', async () => {
  const lost = lostRecord();
  const read = await refusedBy(fixOf(lost.id));
  assert.ok(read instanceof NotFound);
  assert.deepEqual(causeOf(read), { reason: 'UnknownTask', field: 'fix' });
  const followed = await refusedBy(Effect.flatMap(followFix(lost.id, 1), (s) => Stream.runCollect(s)));
  assert.ok(followed instanceof NotFound);
});

test('a start of a fix is not held back by a fix whose task was never filed, and its last install is none', async () => {
  const lost = lostRecord();
  const install = declaredHarnessNeeds().filter((n) => n.name === DEFAULT_HARNESS);
  assert.equal((await run(lastInstallsOf(ROOT, install))).has(DEFAULT_HARNESS), false);
  const before = engine().filings.length;
  const started = await run(startFix({ need: DEFAULT_HARNESS }));
  assert.notEqual(started.id, lost.id);
  assert.equal(engine().filings.length, before + 1);
  assert.equal((await run(lastInstallsOf(ROOT, install))).get(DEFAULT_HARNESS)?.phase, 'pending');
});

test("a start writes the fix's record before it files the task, so a filed task always has one", async () => {
  fs.rmSync(path.join(ROOT, 'fixes'), { recursive: true, force: true });
  const e = engineOf(engine().layer);
  const held: boolean[] = [];
  const watched = {
    ...e,
    file: (spec: Parameters<typeof e.file>[0]) => {
      held.push(spec.id !== undefined && readFixRecord(ROOT, spec.id) !== undefined);
      return e.file(spec);
    },
  } satisfies typeof e;
  await runOver(
    runWith,
    () => PlaceService.layer({ ...stand().place, declared: { ...declared, needs: [IDENTITY, TOOLCHAIN] } }),
    ENV,
  )(watched, startFix({ need: DEFAULT_HARNESS }));
  assert.deepEqual(held, [true]);
});

test('a start of a fix still at work gives it back though another fix of the same need was started since', async () => {
  fs.rmSync(path.join(ROOT, 'fixes'), { recursive: true, force: true });
  const first = await run(startFix({ need: DEFAULT_HARNESS }));
  const removal = await run(startFix({ need: DEFAULT_HARNESS, index: 1 }));
  assert.notEqual(removal.id, first.id);
  const filed = engine().filings.length;
  assert.equal((await run(startFix({ need: DEFAULT_HARNESS }))).id, first.id);
  assert.equal(engine().filings.length, filed, 'the running install was given back, nothing filed');
});

test("the store's tools need is found by its name and filed in the store's folder, its command the need's own", async () => {
  const fix = await run(startFix({ need: 'tools' }));
  const filed = engine().tasks.get(fix.id)?.spec;
  assert.ok(filed);
  assert.equal(filed.harness, 'command');
  assert.equal(filed.cwd, ROOT);
  const { command } = filed.config as { command: string[] };
  assert.ok(command.at(-1)?.endsWith(toolsNeed(ROOT).fixes?.[0]?.command ?? 'no fix'), "the need's fix is what is filed");
});

test("a repository need named by its factory alone runs in the factory's repository once trusted, and is refused, naming the trust, before", async () => {
  const repo = scratch('wf-fix-toolchain-');
  stand().world.repository(repo, { 'a.txt': 'one\n' });
  createFactoryAt(ROOT, { name: 'tooled', volumes: [{ path: repo, readOnly: false }], workflows: [], hires: {}, schedules: {} });
  const refused = await refusedBy(startFix({ need: 'toolchain', factory: 'tooled' }));
  assert.ok(refused instanceof Invalid);
  assert.deepEqual(refused.details, { kind: 'Factory', name: 'tooled', causes: [{ reason: 'Untrusted' }] });
  assert.deepEqual(engine().filings, []);
  await run(trustPlaces([repo]));
  const fix = await run(startFix({ need: 'toolchain', factory: 'tooled' }));
  assert.equal(engine().tasks.get(fix.id)?.spec.cwd, repo);
  assert.equal(fix.factory, 'tooled');
  assert.equal(fix.workflow, undefined);
  const machine = await refusedBy(startFix({ need: 'toolchain' }));
  assert.ok(machine instanceof NotFound, 'a repository need is no need of the machine alone');
});

test("a workflow's need of scope repository is fixed in its factory's repository with its folders, where one with no scope is fixed in the store's", async () => {
  const repo = scratch('wf-fix-scoped-');
  stand().world.repository(repo, { 'a.txt': 'one\n' });
  const dir = path.join(repo, 'workflows', 'dev');
  fs.mkdirSync(dir, { recursive: true });
  const need = (name: string, ...scope: string[]) => [
    `  - name: ${name}`,
    '    message: the tool',
    '    check: exit 1',
    ...scope,
    '    fixes:',
    '      - command: echo installed',
    '        message: install it',
  ];
  fs.writeFileSync(
    path.join(dir, 'WORKFLOW.md'),
    ['---', 'description: A test workflow.', 'needs:', ...need('inside', '    scope: repository'), ...need('outside'), '---', ''].join(
      '\n',
    ),
  );
  createFactoryAt(ROOT, { name: 'scoped', volumes: [{ path: repo, readOnly: false }], workflows: ['dev'], hires: {}, schedules: {} });
  await run(trustPlaces([repo]));
  const inside = engine().tasks.get((await run(startFix({ need: 'inside', factory: 'scoped', workflow: 'dev' }))).id)?.spec;
  assert.ok(inside);
  assert.equal(inside.cwd, repo);
  const env = (inside.config as { env: Record<string, string> }).env;
  assert.equal(env.WF_WORKFLOW_FILES, dir);
  assert.ok(env.WF_CARRIED_FILES, 'told the carried files, as the check is');
  const outside = engine().tasks.get((await run(startFix({ need: 'outside', factory: 'scoped', workflow: 'dev' }))).id)?.spec;
  assert.equal(outside?.cwd, ROOT);
});

test("a workflow's need of scope repository is fixed in its factory's repository, and refused where the factory has none; one with no scope in none", () => {
  const scoped: Need = { name: 'inside', message: 'the tool', check: 'exit 1', scope: 'repository' };
  const unscoped: Need = { name: 'outside', message: 'the tool', check: 'exit 1' };
  const w = { factory: 'f', workflow: 'dev', dir: '/w' };
  assert.deepEqual(ownRepository(scoped, { ...w, repository: '/r' }), { repository: '/r' });
  assert.deepEqual(ownRepository(unscoped, { ...w, repository: '/r' }), {}, 'a need that says no scope is fixed in the store');
  assert.throws(() => ownRepository(scoped, w), Invalid, 'a factory with no repository');
  assert.deepEqual(ownRepository(unscoped, w), {});
});
