/**
 * The runs that hold their own copy of their factory's home, `runs/<id>/home/<hex>/`, are converted by the tick (`homeConverted`): a run
 * that is not over keeps the folder its sessions started in, since a harness resumes a session only from the folder it ran in; once it is
 * over and no task of it is at work its copy is kept in the store, its record names it (`frozenHome`) and no longer its own copy, the
 * copy's trust is taken back and the copy removed; and once nothing is left to do the store's mark says so.
 * Wherever the daemon is killed the next one ends with the home in the store and the record naming it.
 * Each test plants an old run in a store of its own, since a process remembers a store's conversion.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills } from '@emyann/tsverify/lifecycle';
import { scratch, unlocked } from 'test-kit/scratch';
import { staged } from './story.ts';
import { plantRunStatus, rewriteRun, runRecord } from '../testing.ts';
import { startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf, trustedFolder } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { keyspaceAt, keyspaceFile, keyspacesClosed } from '../src/keyspace/keyspace.store.ts';
import { frozenKey, HOME_CONVERTED_KEY } from '../src/frozen/frozen-keys.ts';
import { formerHomeOf, runHomeAt } from '../src/store-files/paths.store.ts';
import { workflowFilesDigest, workflowFilesOf } from '../src/frozen/files.store.ts';
import { harnessFolderOf } from '../src/factory/harness-folder/harness-folder.ts';
import { trustRunHome } from '../src/trust/home.verb.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { parseWorkflow } from '../src/workflow.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-home-converted-');
const WORLDS = scratch('wf-home-kills-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });

let planted = 0;

/** The conversion as a process that has not run it yet has it: a module of its own, with no store remembered. */
const freshConversion = async () => {
  vi.resetModules();
  return (await import('../src/frozen/home-converted.verb.ts')).homeConverted;
};

/** A run written before the store kept homes: its record naming `homeFiles`, its copy under `runs/<id>/home/<hex>/`, trusted. */
async function oldRun(storeConverted = true) {
  planted += 1;
  for (const earlier of fs.existsSync(path.join(ROOT, 'runs')) ? fs.readdirSync(path.join(ROOT, 'runs')) : [])
    fs.rmSync(path.join(ROOT, 'runs', earlier, 'home'), { recursive: true, force: true });
  const marked = await Effect.runPromise((await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)))).docGet(HOME_CONVERTED_KEY));
  if (marked !== undefined)
    await Effect.runPromise(
      (await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)))).docWrite(HOME_CONVERTED_KEY, { verb: 'delete', expected: null, value: '' }),
    );
  process.env.CLAUDE_CONFIG_DIR = scratch('wf-home-converted-engine-');
  const dir = path.join(ROOT, 'workflows', `old-${planted}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\n---\nBuild.\n');
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  const run = await stage.runPlaced(startRun({ brief: 'build', repo, workflowDir: dir }));
  const staging = scratch('wf-home-converted-copy-');
  fs.writeFileSync(path.join(staging, 'CLAUDE.md'), `# home ${planted}\n`);
  const hex = workflowFilesDigest(workflowFilesOf(staging));
  const own = formerHomeOf(ROOT, run.id, hex);
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.cpSync(staging, own, { recursive: true });
  const { agentFiles, ...unconverted } = runRecord(ROOT, run.id);
  assert.ok(rewriteRun(ROOT, { ...(storeConverted ? { ...unconverted, agentFiles } : unconverted), homeFiles: hex }));
  const record = runRecord(ROOT, run.id);
  const step = parseWorkflow('build', '---\nkind: step\nplace: git\n---\nBuild.\n');
  assert.equal(trustRunHome(ROOT, { ...record, factory: 'design' }, [step]), undefined);
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
  const converting = await freshConversion();
  const pass = (views: readonly { id: string; phase: string }[] = []) =>
    Effect.runPromise(converting(views as never).pipe(Effect.provide(StoreRoot.layer(ROOT))));
  const observed = async (status: string) =>
    plantRunStatus(
      ROOT,
      run.id,
      JSON.stringify({
        metadata: { name: run.id, namespace: 'default', creationTimestamp: '2026-10-14T09:30:00.000Z', labels: {} },
        spec: {},
        status: { status },
      }),
    );
  return { id: run.id, hex, own, keyspace, pass, observed, record };
}

describe("the conversion of a run holding its own copy of its factory's home", () => {
  test('a run that is not over keeps its copy, whatever its status, and the store is not marked while it waits', async () => {
    const old = await oldRun();
    assert.deepEqual(await old.pass(), { converted: 0, removed: 0, waiting: 1 }, 'no observed status: not over');
    await old.observed('failed');
    assert.deepEqual(await old.pass(), { converted: 0, removed: 0, waiting: 1 }, 'failed is not over');
    assert.equal(runRecord(ROOT, old.id).homeFiles, old.hex, 'its record is as it was');
    assert.equal(runHomeAt(ROOT, runRecord(ROOT, old.id)), old.own, 'its sessions still start in its own copy');
    assert.equal(await Effect.runPromise(old.keyspace.docGet(HOME_CONVERTED_KEY)), undefined, 'not marked while a run waits');
  });
  test('a run over and idle whose record is not converted to the store yet waits: the home it would name is pointed to by no record', async () => {
    const old = await oldRun(false);
    await old.observed('succeeded');
    assert.deepEqual(await old.pass(), { converted: 0, removed: 0, waiting: 1 });
    assert.equal(runRecord(ROOT, old.id).homeFiles, old.hex, 'its record is as it was');
    assert.equal(runRecord(ROOT, old.id).frozenHome, undefined);
    assert.ok(fs.existsSync(old.own), 'its copy stays');
  });
  test('a run that is over but has a task at work waits for it', async () => {
    const old = await oldRun();
    await old.observed('succeeded');
    assert.deepEqual(await old.pass([{ id: `${old.id}-build`, phase: 'running' }]), { converted: 0, removed: 0, waiting: 1 });
    assert.ok(fs.existsSync(old.own), 'its copy stays');
  });
  test("a run that is over and idle has its copy kept in the store, its record rewritten, its copy's trust taken back and the copy removed", async () => {
    const old = await oldRun();
    await old.observed('succeeded');
    const real = fs.realpathSync(old.own);
    const folder = harnessFolderOf(ROOT, 'design', 'claude');
    assert.equal(trustedFolder('claude', real, undefined, undefined, folder), true, 'its copy is trusted while its sessions start there');
    assert.deepEqual(await old.pass(), { converted: 1, removed: 1, waiting: 0 });
    assert.equal(trustedFolder('claude', real, undefined, undefined, folder), false, "the copy's trust is taken back");
    const record = runRecord(ROOT, old.id);
    assert.equal(record.frozenHome, old.hex, 'the same files keep the same digest');
    assert.equal(record.homeFiles, undefined);
    assert.equal(fs.readFileSync(path.join(runHomeAt(ROOT, record) ?? '', 'CLAUDE.md'), 'utf8').startsWith('# home'), true);
    const held = await Effect.runPromise(
      Effect.result(old.keyspace.docWrite(frozenKey(old.hex), { verb: 'delete', expected: null, value: '' })),
    );
    assert.ok(held._tag === 'Failure' && held.failure.refusal === 'referenced', 'the record points to the home in the store');
    assert.equal(fs.existsSync(path.join(ROOT, 'runs', old.id, 'home')), false, 'no copy is left under the run');
    assert.equal(fs.existsSync(path.join(ROOT, 'imported')), false, 'nothing is moved aside');
    assert.ok((await Effect.runPromise(old.keyspace.docGet(HOME_CONVERTED_KEY))) !== undefined, 'the store says it is converted');
  });
  test('once the store is marked a later process reads that one key and lists no run folder', async () => {
    const old = await oldRun();
    await old.observed('succeeded');
    await old.pass();
    const fresh = await freshConversion();
    const opened = vi.spyOn(fs, 'opendirSync');
    const again = await Effect.runPromise(fresh([]).pipe(Effect.provide(StoreRoot.layer(ROOT))));
    assert.deepEqual(again, { converted: 0, removed: 0, waiting: 0 });
    assert.equal(opened.mock.calls.length, 0, 'no folder of runs/ was listed');
    opened.mockRestore();
  });
});

test('a daemon killed while it converts a home loses no file of it and leaves no copy of it, wherever it is killed', async () => {
  const old = await oldRun();
  await old.observed('succeeded');
  const [first, next] = [await freshConversion(), await freshConversion()];
  Effect.runSync(keyspacesClosed);
  await exploreKills(() => {
    const root = fs.mkdtempSync(path.join(WORLDS, 'w-'));
    fs.cpSync(ROOT, root, { recursive: true });
    let acts = 0;
    const marked = Effect.sync(() => fs.writeFileSync(path.join(root, `act-${++acts}`), ''));
    const pass = (converting: typeof first) =>
      Effect.runSync(
        Effect.gen(function* () {
          const door = yield* RunDoor;
          const rewrite: typeof door.runs.rewrite = (run) => Effect.ensuring(Effect.andThen(marked, door.runs.rewrite(run)), marked);
          return yield* converting([]).pipe(Effect.provideService(RunDoor, { ...door, runs: { ...door.runs, rewrite } }));
        }).pipe(Effect.provide(StoreRoot.layer(root))),
      );
    return {
      program: () => void pass(first),
      recovery: () => void pass(next),
      invariant: () => {
        const record = runRecord(root, old.id);
        if (record.homeFiles !== undefined || record.frozenHome !== old.hex) return 'the record does not name the home in the store';
        if (!fs.existsSync(path.join(runHomeAt(root, record) ?? '', 'CLAUDE.md'))) return 'the home is not in the store';
        return fs.existsSync(path.join(root, 'runs', old.id, 'home')) ? 'the copy is left under the run' : null;
      },
      close: () => {
        Effect.runSync(keyspacesClosed);
        unlocked(root);
        fs.rmSync(root, { recursive: true, force: true });
      },
    };
  });
});
