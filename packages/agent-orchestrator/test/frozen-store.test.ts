/**
 * What a run freezes is kept once in the store, under the digest of its content (`frozen/<hex>`, `/registry/frozen/<hex>`), and its record
 * points to it: a start and a refresh write nothing under `runs/<id>/` but artifacts, inputs, work and home, so a per-run copy cannot come
 * back; two runs of one workflow share one folder per content; the keyspace refuses to delete content a run names; and a refresh writes
 * new content under a new digest, leaves the old as it was, and moves the run's pointers to the new key.
 */
import { describe, test } from 'vitest';
import { Fiber, PubSub } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { steeredClock } from './steered.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { StoreWrites } from '../src/pace/pace.store.ts';
import { FrozenDoor, frozenRecords } from '../src/frozen/frozen.store.ts';
import { FROZEN_CONVERTED_KEY, FROZEN_KEPT_FOR, frozenKey as frozenKeyOf, HOME_CONVERTED_KEY } from '../src/frozen/frozen-keys.ts';
import { tableKeyOf } from '../src/keyspace/index.ts';
import { frozenSweep, frozenSweepOnce } from '../src/frozen/sweep.verb.ts';
import { trustRunHome } from '../src/trust/home.verb.ts';
import { parseWorkflow } from '../src/workflow.ts';
import { trustedFolder } from '../src/runtime-client.ts';
import { harnessFolderOf } from '../src/factory/harness-folder/harness-folder.ts';
import { RUN_FORGETTING_PREFIX, runKey } from '../src/runs/run-keys.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { agentDirOf, attachWorkflowAt, dropRun, plantFactory, runRecord, runText } from '../testing.ts';
import { advanceRun, startRun, runWith as runEngine } from '../src/runner.ts';
import { refreshRun } from '../src/revisions/pin.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { frozenKey } from '../src/frozen/frozen-keys.ts';
import { frozenDir } from '../src/record/places.store.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-frozen-store-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const { runWith, runPlaced } = stage;

/** The folders a run may hold of its own: what it makes and what it is given. */
const OWN = ['artifacts', 'inputs', 'work'];

let teams = 0;

/** A workflow of one step `build` with a carried folder beside it, its agent and its skill, each named for the team. */
function team(note = "The step's own note.") {
  teams += 1;
  const name = `team-${teams}`;
  const [agent, skill] = [`builder-${teams}`, `build-a-thing-${teams}`];
  const dir = path.join(ROOT, 'workflows', name);
  fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'workflows', 'skills', skill), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'workflows', 'carried'), { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'workflows', 'carried', 'helper.ts'), `export const team = ${teams};\n`);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'build.md'), `---\nkind: step\nplace: git\nagent: ${agent}\n---\n${note}\n`);
  const agentFile = path.join(ROOT, 'workflows', 'agents', `${agent}.md`);
  fs.writeFileSync(agentFile, `---\nskills: ${skill}\n---\nYou build.\n`);
  fs.writeFileSync(
    path.join(ROOT, 'workflows', 'skills', skill, 'SKILL.md'),
    `---\nname: ${skill}\ndescription: Use this when a thing is to be built.\n---\nHow to build a thing.\n`,
  );
  return { dir, agent, skill, agentFile };
}

/** A repository with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

const started = (dir: string) => runPlaced(startRun({ brief: 'build a thing', repo: aRepo(), workflowDir: dir, isolate: false }));

/** What the keyspace says of deleting the doc row `key` names: the refusal's name, or `deleted` where it was. */
const deleting = async (key: string) => {
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
  const gone = { verb: 'delete', expected: null, value: '' } as const;
  const result = await Effect.runPromise(Effect.result(keyspace.docWrite(key, gone)));
  return result._tag === 'Success' ? 'deleted' : result.failure.refusal;
};

/** The door's `pruned` at `now`, over the scratch store: the digests it removed. */
const pruned = (now: number) =>
  Effect.runPromise(
    Effect.gen(function* () {
      return yield* (yield* FrozenDoor).frozen.pruned(now);
    }).pipe(Effect.provideService(StoreRoot, ROOT)),
  );

/** Deletes a run's row as the last step of `nemia delete runs` does: the row and what hangs from it, its pointers with them. */
const deletedRun = async (id: string) => {
  dropRun(ROOT, id);
  assert.equal(runRecordExists(id), false);
};

/** Whether the store holds a record of the run `id`. */
const runRecordExists = (id: string) => runText(ROOT, id) !== undefined;

/** What the store's frozen folder holds now, by name. */
const heldNames = () => fs.readdirSync(frozenDir(ROOT)).sort();

/** Every file under `dir` with its bytes, by its path from it. */
const filesOf = (dir: string) =>
  Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((p) => fs.statSync(path.join(dir, p)).isFile())
      .sort()
      .map((p) => [p, fs.readFileSync(path.join(dir, p), 'utf8')]),
  );

describe('frozen content is kept once, and a run points to it', () => {
  test('a start, a pass and a refresh write nothing under runs/<id>/ but artifacts, inputs and work', async () => {
    const t = team();
    const run = await started(t.dir);
    const b = stage.board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const held = fs.readdirSync(path.join(ROOT, 'runs', run.id));
    assert.deepEqual(
      held.filter((name) => !OWN.includes(name)),
      [],
      `a run's own folder holds a copy: ${held.join(', ')}`,
    );
    const record = runRecord(ROOT, run.id);
    assert.ok(record.workflowFiles && record.carriedFiles && record.agentFiles?.build, 'the record names what it froze by digest');
  });
  test('two runs of one workflow share one folder per content, each record pointing to it: the keyspace refuses to delete it', async () => {
    const t = team();
    const [first, second] = [await started(t.dir), await started(t.dir)];
    const [a, b] = [runRecord(ROOT, first.id), runRecord(ROOT, second.id)];
    assert.equal(a.workflowFiles, b.workflowFiles);
    assert.equal(a.carriedFiles, b.carriedFiles);
    assert.equal(a.agentFiles?.build, b.agentFiles?.build);
    for (const hex of [a.workflowFiles, a.carriedFiles, a.agentFiles?.build])
      assert.equal(await deleting(frozenKey(hex ?? assert.fail('named'))), 'referenced', 'a live run names it');
    assert.ok(fs.readdirSync(frozenDir(ROOT)).length >= 3, 'each content has its folder');
  });
  test('a run on a volume whose dependencies ship skills keeps their plugin once in the store, and its folder holds no copy of it', async () => {
    const t = team();
    const repo = aRepo();
    fs.mkdirSync(path.join(repo, 'deps', 'pkg', 'skills', 'dep-x'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'deps', 'pkg', 'skills', 'dep-x', 'SKILL.md'), '---\nname: dep-x\ndescription: Does x.\n---\nBody.\n');
    plantFactory(
      ROOT,
      'depfac',
      JSON.stringify({
        name: 'depfac',
        volumes: [{ path: repo, readOnly: false, dependencySkills: ['deps/*/skills/*'] }],
        workflows: [],
        hires: {},
        schedules: {},
        instruction: { store: true },
      }),
    );
    attachWorkflowAt(ROOT, { factory: 'depfac', workflow: path.basename(t.dir) });
    const run = await runPlaced(startRun({ brief: 'build a thing', repo, workflowDir: t.dir, factory: 'depfac', isolate: false }));
    const kept = runRecord(ROOT, run.id).dependencyFiles ?? assert.fail('the record names the dependencies plugin');
    assert.ok(fs.existsSync(path.join(frozenDir(ROOT, kept), 'skills', 'dep-x', 'SKILL.md')), 'the plugin is kept in the store');
    assert.equal(await deleting(frozenKey(kept)), 'referenced', 'the record points to it');
    assert.equal(fs.existsSync(path.join(ROOT, 'runs', run.id, 'dependencies')), false, 'no copy under the run');
  });
  test('a refresh keeps new content under a new digest and leaves the old as it was; the pointers move with it', async () => {
    const t = team();
    const run = await started(t.dir);
    const b = stage.board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.end(`${run.id}-build`, 'failed');
    const was = runRecord(ROOT, run.id).agentFiles?.build ?? assert.fail('rendered');
    const oldDir = frozenDir(ROOT, was);
    const [before, mtime] = [filesOf(oldDir), fs.statSync(oldDir).mtimeMs];
    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const now = runRecord(ROOT, run.id).agentFiles?.build ?? assert.fail('rendered again');
    assert.notEqual(now, was, 'new content is a new digest');
    assert.deepEqual(filesOf(oldDir), before, 'the old folder is as it was');
    assert.equal(fs.statSync(oldDir).mtimeMs, mtime);
    assert.match(fs.readFileSync(path.join(agentDirOf(ROOT, run.id, 'build'), 'prompt.md'), 'utf8'), /You build it differently/);
    assert.equal(await deleting(frozenKey(now)), 'referenced', 'the record points to the new key');
    assert.equal(await deleting(frozenKey(was)), 'deleted', 'and no longer to the old');
  });
  test('the folders only a step the run kept still reads are pointed to, once the run has moved to new ones', async () => {
    const t = team();
    const review = path.join(t.dir, 'review.md');
    fs.writeFileSync(review, `---\nkind: step\nplace: git\nafter: build\nagent: ${t.agent}\n---\nReview it.\n`);
    const run = await started(t.dir);
    const b = stage.board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const was = runRecord(ROOT, run.id);
    fs.rmSync(review);
    fs.writeFileSync(path.join(ROOT, 'workflows', 'carried', 'helper.ts'), 'export const moved = true;\n');
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const now = runRecord(ROOT, run.id);
    for (const folder of ['workflowFiles', 'carriedFiles'] as const) {
      assert.notEqual(now[folder], was[folder], `the run's ${folder} moved`);
      assert.equal(await deleting(frozenKey(was[folder] ?? assert.fail('named'))), 'referenced', `the kept step still reads its ${folder}`);
    }
  });
});

describe('the sweep removes frozen content no run names', () => {
  test('content two runs name survives deleting one of them, and goes after the second is deleted and the grace has passed', async () => {
    const t = team();
    const [first, second] = [await started(t.dir), await started(t.dir)];
    const record = runRecord(ROOT, first.id);
    const shared = [record.workflowFiles, record.carriedFiles, record.agentFiles?.build].map((hex) => hex ?? assert.fail('named'));
    const start = Date.now();
    const later = start + FROZEN_KEPT_FOR + 1000;
    await deletedRun(first.id);
    await pruned(later);
    for (const hex of shared) {
      assert.ok(fs.existsSync(frozenDir(ROOT, hex)), 'a run still names it: the folder stays');
      assert.equal(await deleting(frozenKey(hex)), 'referenced');
    }
    await deletedRun(second.id);
    await pruned(Date.now());
    for (const hex of shared) assert.ok(fs.existsSync(frozenDir(ROOT, hex)), 'no run names it, but its grace has not passed');
    const gone = await pruned(later);
    for (const hex of shared) {
      assert.ok(gone.includes(hex));
      assert.equal(fs.existsSync(frozenDir(ROOT, hex)), false, 'no run names it and its grace has passed: the folder goes');
      assert.equal(await deleting(frozenKey(hex)), 'missing', 'and its record');
    }
    assert.deepEqual(
      heldNames().filter((name) => name.startsWith('.gone-')),
      [],
      'nothing moved aside is left',
    );
  });
  test('a home the sweep removes has its trust taken back with it: trust follows the content', async () => {
    process.env.CLAUDE_CONFIG_DIR = scratch('wf-sweep-engine-');
    const hex = 'c'.repeat(64);
    const dir = frozenDir(ROOT, hex);
    fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'sub', 'CLAUDE.md'), '# home\n');
    const step = parseWorkflow('look', '---\nkind: step\nplace: git\n---\nLook.\n');
    assert.equal(trustRunHome(ROOT, { id: 'r-sweep', frozenHome: hex, factory: 'design' }, [step]), undefined);
    const folder = harnessFolderOf(ROOT, 'design', 'claude');
    const real = fs.realpathSync(dir);
    assert.equal(trustedFolder('claude', real, undefined, undefined, folder), true, 'trusted while it is kept');
    const old = new Date(Date.now() - 2 * FROZEN_KEPT_FOR);
    for (const at of [path.join(dir, 'sub'), dir]) fs.utimesSync(at, old, old);
    const gone = await Effect.runPromise(frozenSweepOnce().pipe(Effect.provideService(StoreRoot, ROOT)));
    assert.ok(gone.includes(hex), 'no record names it and its grace has passed');
    assert.equal(fs.existsSync(dir), false);
    assert.equal(trustedFolder('claude', real, undefined, undefined, folder), false, 'its trust went with it');
  });
  test('bytes no record names go once past their grace, and a half-written sibling with them', async () => {
    const [stray, half] = ['a'.repeat(64), `.${'b'.repeat(12)}-abc123`].map((name) => path.join(frozenDir(ROOT), name));
    for (const dir of [stray, half]) fs.mkdirSync(dir, { recursive: true });
    const wrote = Math.floor(fs.statSync(stray).mtimeMs);
    await pruned(wrote + 1000);
    assert.ok(fs.existsSync(stray) && fs.existsSync(half), 'within the grace they stay');
    await pruned(wrote + FROZEN_KEPT_FOR + 1000);
    assert.equal(fs.existsSync(stray) || fs.existsSync(half), false, 'past it they go');
  });
  test('a keep and a sweep of the same content serialize: a content just kept stays, and one swept aside is written again', async () => {
    const files = [{ path: 'a.txt', bytes: Buffer.from('kept one'), mode: 0o644 }];
    const kept = async () =>
      Effect.runPromise(
        Effect.gen(function* () {
          return yield* (yield* FrozenDoor).frozen.keep(files);
        }).pipe(Effect.provideService(StoreRoot, ROOT)),
      );
    const hex = await kept();
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
    const old = await Effect.runPromise(keyspace.docGet(frozenKey(hex)));
    assert.ok(old);
    const stale = new Date(Date.now() - 2 * FROZEN_KEPT_FOR).toISOString();
    await Effect.runPromise(
      keyspace.docWrite(frozenKey(hex), {
        verb: 'update',
        expected: old.revision,
        value: JSON.stringify({ createdAt: stale, keptAt: stale }),
      }),
    );
    assert.equal(await kept(), hex);
    assert.deepEqual(await pruned(Date.now()), [], 'a keep stamped it: the sweep leaves it');
    assert.ok(fs.existsSync(frozenDir(ROOT, hex)));
    const aside = path.join(frozenDir(ROOT), `.gone-${hex}-x`);
    const current = await Effect.runPromise(keyspace.docGet(frozenKey(hex)));
    assert.ok(current);
    await Effect.runPromise(keyspace.docWrite(frozenKey(hex), { verb: 'delete', expected: current.revision, value: '' }));
    fs.renameSync(frozenDir(ROOT, hex), aside);
    assert.equal(await kept(), hex);
    assert.ok(fs.existsSync(path.join(frozenDir(ROOT, hex), 'a.txt')), 'written again');
    assert.ok(await Effect.runPromise(keyspace.docGet(frozenKey(hex))), 'and its record made');
    await pruned(Date.now());
    assert.equal(fs.existsSync(aside), false, 'what was moved aside is removed');
  });
  test('a sweep that commits between a keep finding its folder and stamping it: the keep writes the folder again and makes its record', async () => {
    const files = [{ path: 'b.txt', bytes: Buffer.from('kept two'), mode: 0o644 }];
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
    const start = Date.now();
    let swept = false;
    const interleaved: typeof keyspace = {
      ...keyspace,
      within: (body) =>
        Effect.suspend(() => {
          if (swept) return keyspace.within(body);
          swept = true;
          return Effect.andThen(Effect.orDie(door.frozen.pruned(start + 2 * FROZEN_KEPT_FOR)), keyspace.within(body));
        }),
    };
    const door = frozenRecords(Effect.succeed(interleaved), ROOT);
    swept = true;
    const hex = await Effect.runPromise(door.frozen.keep(files));
    const old = await Effect.runPromise(keyspace.docGet(frozenKey(hex)));
    assert.ok(old);
    const stale = new Date(Date.now() - 2 * FROZEN_KEPT_FOR).toISOString();
    await Effect.runPromise(
      keyspace.docWrite(frozenKey(hex), {
        verb: 'update',
        expected: old.revision,
        value: JSON.stringify({ createdAt: stale, keptAt: stale }),
      }),
    );
    swept = false;
    assert.equal(await Effect.runPromise(door.frozen.keep(files)), hex);
    assert.ok(fs.existsSync(path.join(frozenDir(ROOT, hex), 'b.txt')), 'the folder is there');
    assert.ok(await Effect.runPromise(keyspace.docGet(frozenKey(hex))), 'and its record');
    assert.deepEqual(
      heldNames().filter((name) => name.startsWith('.gone-')),
      [],
    );
  });
  test('a run deleted wakes a pass before the backstop, a run written does not', WAITED, async (t) => {
    const hub = Effect.runSync(PubSub.sliding<string>(16));
    const clock = steeredClock();
    const loop = Effect.runFork(
      frozenSweep().pipe(Effect.provide(clock.layer), Effect.provideService(StoreRoot, ROOT), Effect.provideService(StoreWrites, hub)),
    );
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
    await until(t, () => clock.asked.length === 1, 'the first pass done', { bell: clock.bell });
    Effect.runSync(PubSub.publish(hub, runKey('someone')));
    await clock.adjust(0);
    assert.equal(clock.asked.includes(1_000), false, 'a run written wakes no pass');
    Effect.runSync(PubSub.publish(hub, `${RUN_FORGETTING_PREFIX}someone`));
    await until(t, () => clock.asked.includes(1_000), 'the floor asked', { bell: clock.bell });
    await clock.adjust(1_000);
    await until(t, () => clock.asked.filter((ms) => ms === 600_000).length === 2, 'a second pass done', { bell: clock.bell });
  });
});

test('a frozen record and each conversion mark are the rows of their tables their keys name', () => {
  assert.equal(frozenKeyOf('ab12'), tableKeyOf('frozen', '', 'ab12'));
  assert.equal(FROZEN_CONVERTED_KEY, tableKeyOf('conversions', '', 'frozen'));
  assert.equal(HOME_CONVERTED_KEY, tableKeyOf('conversions', '', 'home'));
});
