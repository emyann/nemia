/**
 * A run's record names its parsed steps by the digest of their content (`stepsFiles`) and holds no step and no agent's text: the steps
 * are kept once in the frozen store as `steps.json`, and the keyspace refuses to delete steps a run names.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { keepSteps, plantRawRecord, plantRecord, recordText, runRecord, stepsOfRecord } from '../testing.ts';
import { startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { STEPS_CONVERTED_KEY, frozenKey } from '../src/frozen/frozen-keys.ts';
import { frozenDir } from '../src/record/places.store.ts';
import { runKey } from '../src/runs/run-keys.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-frozen-steps-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const { runPlaced } = stage;

const SENTENCE = 'A sentence only this step body holds, never to be copied into a record.';

const team = () => {
  const dir = path.join(ROOT, 'workflows', 'steps-team');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'build.md'), `---\nplace: git\n---\n${SENTENCE}\n`);
  return dir;
};

const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

const started = () => runPlaced(startRun({ brief: 'build a thing', repo: aRepo(), workflowDir: team(), isolate: false }));

const rawOf = async (id: string) => {
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
  return (await Effect.runPromise(keyspace.get(runKey(id))))?.value ?? assert.fail('the record is in the keyspace');
};

describe('a run record holds its steps by digest, never their text', () => {
  test('the record names the steps by digest and holds no step and no agent text; the store holds them', async () => {
    const run = await started();
    const raw = await rawOf(run.id);
    assert.equal('workflow' in JSON.parse(raw), false, 'the record holds no workflow');
    assert.equal(raw.includes(SENTENCE), false, 'no step body is in the record');
    const hex = runRecord(ROOT, run.id).stepsFiles ?? assert.fail('the record names its steps by digest');
    const kept = fs.readFileSync(path.join(frozenDir(ROOT, hex), 'steps.json'), 'utf8');
    assert.ok(kept.includes(SENTENCE), 'the frozen steps hold the body');
  });
  test('the keyspace refuses to delete steps a run names', async () => {
    const run = await started();
    const hex = runRecord(ROOT, run.id).stepsFiles ?? assert.fail('named');
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
    const result = await Effect.runPromise(Effect.result(keyspace.write(frozenKey(hex), { verb: 'delete', expected: null, value: '' })));
    assert.equal(result._tag === 'Success' ? 'deleted' : result.failure.refusal, 'referenced');
  });
});

describe('a store kept before steps were named by digest is converted when it is opened', () => {
  const OLD = 'run-old';
  const REVISION = '/registry/revisions/workflow/x';

  const planted = async () => {
    const run = await started();
    const steps = stepsOfRecord(ROOT, run.id);
    const {
      stepsFiles: _named,
      workflowFiles: _workflow,
      carriedFiles: _carried,
      homeFiles: _home,
      dependencyFiles: _dependencies,
      agentFiles: _agents,
      ...rest
    } = JSON.parse(await rawOf(run.id));
    const other = scratch('wf-frozen-steps-old-');
    plantRawRecord(other, runKey(OLD), JSON.stringify({ ...rest, id: OLD, workflow: steps }));
    plantRawRecord(other, REVISION, '{}');
    return { other, steps, rest };
  };

  const rawIn = async (root: string, key: string) => {
    const keyspace = await Effect.runPromise(keyspaceAt(root.endsWith('.before-steps') ? root : keyspaceFile(root)));
    return (await Effect.runPromise(keyspace.get(key)))?.value;
  };

  test('the record names its steps by digest, every other field as it was, and a copy of the file is kept first', async () => {
    const { other, steps, rest } = await planted();
    const run = runRecord(other, OLD);
    const hex = run.stepsFiles ?? assert.fail('the record names its steps by digest');
    assert.deepEqual(
      JSON.parse(fs.readFileSync(path.join(frozenDir(other, hex), 'steps.json'), 'utf8')),
      JSON.parse(JSON.stringify(steps)),
    );
    const raw = JSON.parse((await rawIn(other, runKey(OLD))) ?? assert.fail('the record is there'));
    assert.equal('workflow' in raw, false, 'the record holds no workflow');
    const without = (record: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'stepsFiles' && key !== 'approvedFirst'));
    assert.deepEqual(without(raw), without({ ...rest, id: OLD }));
    assert.equal(await rawIn(other, REVISION), undefined, 'the ledger of revisions is gone');
    assert.ok(await rawIn(other, STEPS_CONVERTED_KEY), 'the conversion is marked');
    const copy = path.join(other, 'db', 'state.db.before-steps');
    assert.equal(fs.existsSync(copy), true, 'a copy of the file was made');
    assert.ok(
      'workflow' in JSON.parse((await rawIn(copy, runKey(OLD))) ?? assert.fail('the old record is in the copy')),
      'the copy holds the old shape',
    );
    assert.equal(await rawIn(copy, STEPS_CONVERTED_KEY), undefined, 'the copy was made before the conversion');
  });

  test('a second open writes nothing', async () => {
    const { other } = await planted();
    runRecord(other, OLD);
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(other)));
    const head = await Effect.runPromise(keyspace.head);
    runRecord(other, OLD);
    assert.equal(await Effect.runPromise(keyspace.head), head);
  });
});

describe("a test plants a run's steps as the store keeps them", () => {
  const STEPS = [{ name: 'build', after: [], body: 'Build it.' }];
  const record = (id: string) => ({
    id,
    place: { kind: 'folder' },
    workspace: ROOT,
    brief: 'b',
    createdAt: '2026-12-07T00:00:00.000Z',
    workflowDir: team(),
    steps: {},
  });

  test('plantRecord refuses a record that holds its steps in `workflow`, and writes nothing', () => {
    const root = scratch('wf-frozen-steps-planted-');
    assert.throws(
      () => plantRecord(root, runKey('r-inline'), JSON.stringify({ ...record('r-inline'), workflow: STEPS })),
      (err) => err instanceof Error,
    );
    assert.equal(recordText(root, runKey('r-inline')), undefined, 'no record was planted');
  });

  test('a record whose steps keepSteps kept reads them from the frozen store', () => {
    const root = scratch('wf-frozen-steps-planted-');
    plantRecord(root, runKey('r-kept'), JSON.stringify({ ...record('r-kept'), stepsFiles: keepSteps(root, STEPS) }));
    assert.deepEqual(
      stepsOfRecord(root, 'r-kept').map((step) => step.name),
      ['build'],
    );
  });

  test('the keyspace refuses to let go of the steps a planted record names, as it refuses for a record the Run door wrote', async () => {
    const root = scratch('wf-frozen-steps-planted-');
    const hex = keepSteps(root, STEPS);
    plantRecord(root, runKey('r-pointing'), JSON.stringify({ ...record('r-pointing'), stepsFiles: hex }));
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
    const result = await Effect.runPromise(Effect.result(keyspace.write(frozenKey(hex), { verb: 'delete', expected: null, value: '' })));
    assert.equal(result._tag === 'Success' ? 'deleted' : result.failure.refusal, 'referenced');
  });

  test("the keyspace refuses to let go of a planted record's kept agents, as of its steps, as the Run door points to every digest it names", async () => {
    const root = scratch('wf-frozen-steps-planted-');
    const agents = keepSteps(root, [{ name: 'agents', after: [], body: 'Kept as an agent folder.' }]);
    plantRecord(
      root,
      runKey('r-agents'),
      JSON.stringify({ ...record('r-agents'), stepsFiles: keepSteps(root, STEPS), agentFiles: { build: agents } }),
    );
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
    const result = await Effect.runPromise(Effect.result(keyspace.write(frozenKey(agents), { verb: 'delete', expected: null, value: '' })));
    assert.equal(result._tag === 'Success' ? 'deleted' : result.failure.refusal, 'referenced');
  });
});
