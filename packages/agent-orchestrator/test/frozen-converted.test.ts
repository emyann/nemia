/**
 * The runs written before the frozen store are converted by the tick (`frozenConverted`): each record is given the digests of what it
 * froze, its content kept once in the store and its pointers written; its own copies are removed, only once no
 * task of it is at work; content the store holds is not written again; and once nothing is left to do the store's mark says so and a later
 * process lists no run folder. Wherever the daemon is killed, before or after the record is written and between two folders removed, the
 * passes of the next one end with the record naming its content and the content in the store. Each test plants an old run in a store of
 * its own, since a process remembers a store's conversion.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { exploreKills, NotExplored } from '@emyann/tsverify/lifecycle';
import { scratch, unlocked } from 'test-kit/scratch';
import { staged } from './story.ts';
import { rewriteRun, runRecord } from '../testing.ts';
import { startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { keyspaceAt, keyspaceFile, keyspacesClosed } from '../src/keyspace/keyspace.store.ts';
import type { frozenConverted } from '../src/frozen/converted.verb.ts';
import { FROZEN_CONVERTED_KEY, frozenKey } from '../src/frozen/frozen-keys.ts';
import { formerRemoved } from '../src/store-files/frozen-files.store.ts';
import { frozenDir } from '../src/store-files/paths.store.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import type { Env } from '../src/config/config.store.ts';

/** The store's own folders of a run, which are never a copy. */
const FORMER = ['workflow', 'carried', 'dependencies', 'agents'];

const ROOT = scratch('wf-frozen-converted-');
const WORLDS = scratch('wf-frozen-kills-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });

let planted = 0;

/** The conversion as a process that has not run it yet has it: a module of its own, with no store remembered. */
const freshConversion = async () => {
  vi.resetModules();
  return (await import('../src/frozen/converted.verb.ts')).frozenConverted;
};

/**
 * One run written as before the frozen store: its folders under `runs/<id>/{workflow,carried,dependencies,agents}`, its
 * record naming no `agentFiles` and pointing to nothing, and, unless `kept`, no frozen content.
 */
async function oldRun(kept = false) {
  const root = ROOT;
  planted += 1;
  const dir = path.join(root, 'workflows', `old-${planted}`);
  fs.mkdirSync(path.join(root, 'workflows', 'agents'), { recursive: true });
  fs.mkdirSync(path.join(root, 'workflows', 'carried'), { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(root, 'workflows', 'carried', 'helper.ts'), `export const x = ${planted};\n`);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'build.md'), '---\nkind: step\nplace: git\nagent: older-' + planted + '\n---\nBuild.\n');
  fs.writeFileSync(path.join(root, 'workflows', 'agents', `older-${planted}.md`), `---\n---\nYou build ${planted}.\n`);
  const repo = fs.mkdtempSync(path.join(root, 'repo-'));
  stage.place().world.repository(repo, {});
  const run = await stage.runPlaced(startRun({ brief: 'build', repo, workflowDir: dir }));
  const record = runRecord(root, run.id);
  const hexes = { workflow: record.workflowFiles!, carried: record.carriedFiles!, agent: record.agentFiles!.build };
  const own = path.join(root, 'runs', run.id);
  fs.cpSync(frozenDir(root, hexes.workflow), path.join(own, 'workflow', hexes.workflow), { recursive: true });
  fs.cpSync(frozenDir(root, hexes.carried), path.join(own, 'carried', hexes.carried), { recursive: true });
  fs.cpSync(frozenDir(root, hexes.agent), path.join(own, 'agents', 'build'), { recursive: true });
  for (const entry of fs.readdirSync(own, { recursive: true, withFileTypes: true }))
    if (entry.isDirectory()) fs.chmodSync(path.join(entry.parentPath, entry.name), 0o755);
  fs.mkdirSync(path.join(own, 'dependencies', '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(own, 'dependencies', '.claude-plugin', 'plugin.json'), '{"name":"nemia-dependencies"}\n');
  const { agentFiles: _, ...before } = record;
  assert.ok(rewriteRun(root, before));
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
  if (!kept) {
    for (const hex of Object.values(hexes)) {
      await Effect.runPromise(keyspace.docWrite(frozenKey(hex), { verb: 'delete', expected: null, value: '' }));
      unlocked(frozenDir(root, hex));
      fs.rmSync(frozenDir(root, hex), { recursive: true, force: true });
    }
  }
  const marked = await Effect.runPromise(keyspace.docGet(FROZEN_CONVERTED_KEY));
  if (marked !== undefined) await Effect.runPromise(keyspace.docWrite(FROZEN_CONVERTED_KEY, { verb: 'delete', expected: null, value: '' }));
  const converting = await freshConversion();
  const pass = (views: readonly { id: string; phase: string }[] = []) =>
    Effect.runPromise(converting(views as never).pipe(Effect.provide(StoreRoot.layer(root))));
  return { root, id: run.id, own, hexes, keyspace, pass };
}

/** The refusal the keyspace gives a delete of `key`, or `deleted`. */
const deleting = async (keyspace: Awaited<ReturnType<typeof oldRun>>['keyspace'], key: string) => {
  const result = await Effect.runPromise(Effect.result(keyspace.docWrite(key, { verb: 'delete', expected: null, value: '' })));
  return result._tag === 'Success' ? 'deleted' : result.failure.refusal;
};

describe('the conversion of a run written before the frozen store', () => {
  test('a run with nothing at work is converted at once: its content kept, its pointers written, its copies removed, the store marked', async () => {
    const old = await oldRun();
    const done = await old.pass();
    assert.deepEqual(done, { converted: 1, removed: 1, waiting: 0 });
    const record = runRecord(old.root, old.id);
    assert.equal(record.workflowFiles, old.hexes.workflow, 'its digest stays as it was');
    assert.equal(record.agentFiles?.build, old.hexes.agent);
    assert.ok(record.dependencyFiles, 'its dependencies are digested too');
    const file = path.join(frozenDir(old.root, old.hexes.workflow), 'build.md');
    assert.equal(fs.statSync(file).mode & 0o222, 0, 'no write bit');
    assert.equal(await deleting(old.keyspace, frozenKey(old.hexes.workflow)), 'referenced', 'the record points to it');
    assert.equal(await deleting(old.keyspace, frozenKey(record.dependencyFiles ?? '')), 'referenced');
    assert.deepEqual(
      fs.readdirSync(old.own).filter((name) => FORMER.includes(name)),
      [],
      'no copy is left under the run',
    );
    assert.equal(fs.existsSync(path.join(old.root, 'imported')), false, 'nothing is moved aside');
    assert.ok((await Effect.runPromise(old.keyspace.docGet(FROZEN_CONVERTED_KEY))) !== undefined, 'the store says it is converted');
  });
  test('a run with a task at work is converted but keeps its copies until the task settles, and the pass after removes them without copying again', async () => {
    const old = await oldRun();
    const working = [{ id: `${old.id}-build`, phase: 'running' }];
    assert.deepEqual(await old.pass(working), { converted: 1, removed: 0, waiting: 1 });
    assert.ok(runRecord(old.root, old.id).agentFiles, 'the record is converted');
    assert.deepEqual(
      fs
        .readdirSync(old.own)
        .filter((name) => FORMER.includes(name))
        .sort(),
      [...FORMER].sort(),
      'its copies stay',
    );
    assert.equal(await Effect.runPromise(old.keyspace.docGet(FROZEN_CONVERTED_KEY)), undefined, 'not marked while a run waits');
    const was = fs.statSync(frozenDir(old.root, old.hexes.agent)).mtimeMs;
    assert.deepEqual(await old.pass([{ id: `${old.id}-build`, phase: 'succeeded' }]), { converted: 0, removed: 1, waiting: 0 });
    assert.equal(fs.statSync(frozenDir(old.root, old.hexes.agent)).mtimeMs, was, 'what the store holds is not written again');
    assert.deepEqual(
      fs.readdirSync(old.own).filter((name) => FORMER.includes(name)),
      [],
    );
    assert.ok((await Effect.runPromise(old.keyspace.docGet(FROZEN_CONVERTED_KEY))) !== undefined);
  });
  test('a run whose copies cannot be read is left waiting, and the pass still converts the healthy run beside it and returns', async () => {
    const bad = await oldRun();
    const good = await oldRun();
    fs.symlinkSync(path.join(bad.own, 'agents', 'build', 'prompt.md'), path.join(bad.own, 'agents', 'build', 'link'));
    assert.deepEqual(await good.pass(), { converted: 1, removed: 1, waiting: 1 });
    assert.equal(runRecord(good.root, good.id).agentFiles?.build, good.hexes.agent, 'the healthy run is converted');
    assert.equal(runRecord(bad.root, bad.id).agentFiles, undefined, 'the other keeps its record as it was');
    assert.equal(await Effect.runPromise(good.keyspace.docGet(FROZEN_CONVERTED_KEY)), undefined, 'not marked while a run waits');
    fs.rmSync(bad.own, { recursive: true, force: true });
  });
  test('content the store already holds is not written again', async () => {
    const old = await oldRun(true);
    const was = fs.statSync(frozenDir(old.root, old.hexes.workflow)).mtimeMs;
    await old.pass();
    assert.equal(fs.statSync(frozenDir(old.root, old.hexes.workflow)).mtimeMs, was);
  });
  test('a folder the run no longer holds is named by its content in the store', async () => {
    const old = await oldRun(true);
    fs.rmSync(path.join(old.own, 'workflow'), { recursive: true, force: true });
    await old.pass();
    const record = runRecord(old.root, old.id);
    assert.equal(record.workflowFiles, old.hexes.workflow);
    assert.equal(await deleting(old.keyspace, frozenKey(old.hexes.workflow)), 'referenced', 'the record points to it');
  });
  test('once the store is marked a later process reads that one key and lists no run folder', async () => {
    const old = await oldRun();
    await old.pass();
    const fresh = { frozenConverted: await freshConversion() };
    const opened = vi.spyOn(fs, 'opendirSync');
    const again = await Effect.runPromise(fresh.frozenConverted([]).pipe(Effect.provide(StoreRoot.layer(old.root))));
    assert.deepEqual(again, { converted: 0, removed: 0, waiting: 0 });
    assert.equal(opened.mock.calls.length, 0, 'no folder of runs/ was listed');
    opened.mockRestore();
  });
});

/**
 * The world of a store that holds an old run at rest, copied from `from`: one pass of the process `first`, killed before each write of a
 * file and on both sides of each write of a record, which a file written beside it marks since the search sees no write of the database;
 * then a pass of the process after. `hasty`, the run's copies go before the pass has converted it.
 */
const killed =
  (from: string, id: string, file: string, first: typeof frozenConverted, next: typeof frozenConverted, hasty: boolean) => () => {
    const root = fs.mkdtempSync(path.join(WORLDS, 'w-'));
    fs.cpSync(from, root, { recursive: true });
    let acts = 0;
    const marked = Effect.sync(() => fs.writeFileSync(path.join(root, `act-${++acts}`), ''));
    const pass = (converting: typeof frozenConverted) =>
      Effect.runSync(
        Effect.gen(function* () {
          const door = yield* RunDoor;
          const rewrite: typeof door.runs.rewrite = (run) => Effect.ensuring(Effect.andThen(marked, door.runs.rewrite(run)), marked);
          return yield* converting([]).pipe(Effect.provideService(RunDoor, { ...door, runs: { ...door.runs, rewrite } }));
        }).pipe(Effect.provide(StoreRoot.layer(root))),
      );
    return {
      program: () => {
        if (hasty) formerRemoved(root, id);
        pass(first);
      },
      recovery: () => void pass(next),
      invariant: () => {
        const { workflowFiles = '', carriedFiles = '', dependencyFiles = '', agentFiles } = runRecord(root, id);
        const named = [
          path.join(workflowFiles, 'build.md'),
          path.join(carriedFiles, 'helper.ts'),
          path.join(dependencyFiles, '.claude-plugin', 'plugin.json'),
          path.join(agentFiles?.build ?? '', file),
        ];
        const lost = named.filter((one) => !fs.existsSync(path.join(frozenDir(root), one)));
        if (lost.length > 0) return `lost: ${lost.join(', ')}`;
        const left = fs.readdirSync(path.join(root, 'runs', id)).filter((name) => FORMER.includes(name));
        return left.length === 0 ? null : `left under the run: ${left.join(', ')}`;
      },
      close: () => {
        Effect.runSync(keyspacesClosed);
        unlocked(root);
        fs.rmSync(root, { recursive: true, force: true });
      },
    };
  };

describe('a daemon killed while it converts a run', () => {
  const planted = async () => {
    const old = await oldRun();
    const file = fs.readdirSync(path.join(old.own, 'agents', 'build'))[0];
    Effect.runSync(keyspacesClosed);
    return [ROOT, old.id, file, await freshConversion(), await freshConversion()] as const;
  };
  test('loses nothing the run froze and leaves no copy of it, wherever it is killed', async () => {
    await exploreKills(killed(...(await planted()), false));
  });
  test('REFUSED: copies removed before the record is converted are lost', async () => {
    await assert.rejects(
      exploreKills(killed(...(await planted()), true)),
      (failed) => failed instanceof NotExplored && failed.verdict.status === 'broken',
    );
  });
});
