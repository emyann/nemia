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
import { runRecord } from '../testing.ts';
import { startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { frozenKey } from '../src/frozen/frozen-keys.ts';
import { frozenDir } from '../src/record/places.store.ts';
import { runKey } from '../src/runs/run-keys.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-frozen-steps-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const { runWith, runPlaced } = stage;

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
