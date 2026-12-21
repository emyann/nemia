/**
 * A run's record names its parsed steps by the digest of their content (`stepsFiles`) and holds no step and no agent's text: the steps
 * are kept once in the frozen store as `steps.json`, and the keyspace refuses to delete steps a run names.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { keepSteps, plantRun, runRecord, runText, stepsOfRecord } from '../testing.ts';
import { startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { frozenKey } from '../src/frozen/frozen-keys.ts';
import { frozenDir } from '../src/record/places.store.ts';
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
  fs.writeFileSync(path.join(dir, 'build.md'), `---\nkind: step\nplace: git\n---\n${SENTENCE}\n`);
  return dir;
};

const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

const started = () => runPlaced(startRun({ brief: 'build a thing', repo: aRepo(), workflowDir: team(), isolate: false }));

const rawOf = async (id: string) => runText(ROOT, id) ?? assert.fail('the record is in the keyspace');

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
    const result = await Effect.runPromise(Effect.result(keyspace.docWrite(frozenKey(hex), { verb: 'delete', expected: null, value: '' })));
    assert.equal(result._tag === 'Success' ? 'deleted' : result.failure.refusal, 'referenced');
  });
});

describe("a test plants a run's steps as the store keeps them", () => {
  const STEPS = [{ name: 'build', kind: 'step' as const, after: [], body: 'Build it.' }];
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
      () => plantRun(root, 'r-inline', JSON.stringify({ ...record('r-inline'), workflow: STEPS })),
      (err) => err instanceof Error,
    );
    assert.equal(runText(root, 'r-inline'), undefined, 'no record was planted');
  });

  test('a record whose steps keepSteps kept reads them from the frozen store', () => {
    const root = scratch('wf-frozen-steps-planted-');
    plantRun(root, 'r-kept', JSON.stringify({ ...record('r-kept'), stepsFiles: keepSteps(root, STEPS) }));
    assert.deepEqual(
      stepsOfRecord(root, 'r-kept').map((step) => step.name),
      ['build'],
    );
  });

  test('reading a run reads its frozen steps only where a step record was filed before declared was kept', () => {
    const root = scratch('wf-frozen-steps-planted-');
    const stepsFiles = keepSteps(root, STEPS);
    const filedAs = (id: string, filed: object) =>
      plantRun(root, id, JSON.stringify({ ...record(id), stepsFiles, steps: { build: { taskId: null, ...filed } } }));
    filedAs('r-declared', { closeoutHash: 'h', declared: ['x'] });
    filedAs('r-legacy', { closeoutHash: 'h' });
    const read = vi.spyOn(fs, 'readFileSync');
    const stepsRead = (id: string) => {
      read.mockClear();
      runRecord(root, id);
      return read.mock.calls.some(([file]) => String(file).endsWith('steps.json'));
    };
    try {
      assert.deepEqual([stepsRead('r-declared'), stepsRead('r-legacy')], [false, true]);
    } finally {
      read.mockRestore();
    }
  });

  test('the keyspace refuses to let go of the steps a planted record names, as it refuses for a record the Run door wrote', async () => {
    const root = scratch('wf-frozen-steps-planted-');
    const hex = keepSteps(root, STEPS);
    plantRun(root, 'r-pointing', JSON.stringify({ ...record('r-pointing'), stepsFiles: hex }));
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
    const result = await Effect.runPromise(Effect.result(keyspace.docWrite(frozenKey(hex), { verb: 'delete', expected: null, value: '' })));
    assert.equal(result._tag === 'Success' ? 'deleted' : result.failure.refusal, 'referenced');
  });

  test("the keyspace refuses to let go of a planted record's kept agents, as of its steps, as the Run door points to every digest it names", async () => {
    const root = scratch('wf-frozen-steps-planted-');
    const agents = keepSteps(root, [{ name: 'agents', kind: 'step' as const, after: [], body: 'Kept as an agent folder.' }]);
    plantRun(
      root,
      'r-agents',
      JSON.stringify({ ...record('r-agents'), stepsFiles: keepSteps(root, STEPS), agentFiles: { build: agents } }),
    );
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
    const result = await Effect.runPromise(
      Effect.result(keyspace.docWrite(frozenKey(agents), { verb: 'delete', expected: null, value: '' })),
    );
    assert.equal(result._tag === 'Success' ? 'deleted' : result.failure.refusal, 'referenced');
  });
});
