/**
 * A task's `secretEnv`, against the REAL worker and the files store: the value the engine's `secrets` gives at each spawn reaches the
 * process, and is in no file the engine wrote (not the journal, the feed, the run file or the streams): the command prints it reversed.
 * A task naming a secret the engine does not give ends `unstartable` before anything runs, naming the variable.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { beforeAll, describe, test } from 'vitest';
import { story, teardowns } from 'test-kit/checkpoints';
import { scratch } from 'test-kit/scratch';
import { Engine as EngineService } from '../src/index.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { builtEngine } from './engine.ts';

/** Every file under `dir`, by its path. */
const filesUnder = (dir: string) =>
  fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name));

describe("a task's secretEnv: the value reaches its process alone, and a secret the engine does not give refuses the spawn", WAITED, () => {
  let root!: string;
  let cwd!: string;
  let engine!: import('../src/index.ts').EngineShape;
  let given!: string;
  let missing!: string;
  const valueOf = (task: string) => `v-${task}-the-secret`;
  beforeAll(async () => {
    const t = teardowns();
    root = scratch('ae-secret-env-');
    cwd = scratch('ae-secret-env-cwd-');
    engine = builtEngine(
      EngineService.layer({
        root,
        harnesses: { command: commandHarness },
        secrets: (name, task) => (name === 'one' ? valueOf(task) : undefined),
      }),
    );
    given = await file({ S: 'one' });
    missing = await file({ T: 'other', S: 'one' });
    return t.end;
  });
  const s = story(test);
  const file = (secretEnv: Record<string, string>) =>
    Effect.runPromise(
      engine.file({ brief: 'run it', cwd, harness: 'command', config: { command: ['sh', '-c', 'printf %s "$S" | rev'], secretEnv } }),
    );
  const attempt = async (id: string) => (await Effect.runPromise(engine.view(id))).state;
  s.test('both tasks end', async (sub) => {
    await until(
      sub,
      async () => {
        await Effect.runPromise(engine.tick());
        return (await attempt(given)).settled !== null && (await attempt(missing)).settled !== null;
      },
      'both tasks settled',
      { everyMs: 50 },
    );
  });
  s.test("the process sees the value the engine's secrets gave for its task", async () => {
    assert.equal(await Effect.runPromise(engine.output(given, 'stdout')), valueOf(given).split('').reverse().join(''));
  });
  s.test("no file under the engine's root holds the value; the command printed it reversed", () => {
    const value = valueOf(given);
    const holding = filesUnder(root).filter((f) => fs.readFileSync(f, 'utf8').includes(value));
    assert.deepEqual(holding, []);
    const journal = fs.readFileSync(path.join(root, 'tasks', `${given}.jsonl`), 'utf8');
    assert.ok(journal.includes('secretEnv') && journal.includes('"one"'), "the task's journal names the secret, and the scan covers it");
    assert.ok(
      fs.readFileSync(path.join(root, 'feed.jsonl'), 'utf8').includes('secretEnv'),
      'the feed holds the filing, and the scan covers it',
    );
    assert.ok(filesUnder(path.join(root, 'runs')).length > 0, 'the run file is under the root');
  });
  s.test('a task naming a secret the engine does not give is unstartable, naming the variable, and the process never ran', async () => {
    const state = await attempt(missing);
    assert.equal(state.attempts[0]?.reason, 'unstartable');
    assert.ok(JSON.stringify(state.attempts[0]).includes('`T`'), 'names the variable');
  });
});
