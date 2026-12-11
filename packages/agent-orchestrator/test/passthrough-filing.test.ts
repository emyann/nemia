/**
 * What a step's harness block passes through reaches the runtime on the harness's own key, as written and with no word of it in Nemia: a
 * Claude Code step's variables and flags on `config.claude`, its `tracing: false` beside them, and a Codex step's variables in the task's
 * own environment, beside the variables Nemia sets on every session and never over them. What is refused at load is
 * `src/former/passed.test.ts`'s.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { advanceRun, startRun, runWith } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { runRecord } from '../testing.ts';

const ROOT = scratch('wf-passthrough-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
};
const stage = staged({ runWith, main, engineOf, env: ENV });

/** A repository with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

/** The first task a run of a one-step workflow with these frontmatter lines files, and its config. */
const filedWith = async (lines: string) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), `---\nkind: step\nplace: git\n${lines}---\nimplement it\n`);
  const run = await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: dir, isolate: false }));
  assert.deepEqual((await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, run.id)))).filed, ['implement']);
  const task = stage.board().tasks.get(`${run.id}-implement`);
  assert.ok(task, 'implement was filed');
  return task.spec.config;
};

describe('a harness block is filed on the harness its step runs on, and widens nothing', () => {
  test('a Claude Code step files its variables and flags under claude, with tracing off, and its fence as without them', async () => {
    const plain = await filedWith('claude:\n  fence:\n    tools: Read, Grep\n    disallowedTools: Bash(git push *)\n');
    const passing = await filedWith(
      "tracing: false\nclaude:\n  fence:\n    tools: Read, Grep\n    disallowedTools: Bash(git push *)\n  env:\n    SOME_HARNESS_SWITCH: '1'\n  options:\n    fallbackModel: sonnet\n",
    );
    assert.deepEqual(passing?.claude, { env: { SOME_HARNESS_SWITCH: '1' }, fallbackModel: 'sonnet', tracing: false });
    assert.equal(passing?.env?.SOME_HARNESS_SWITCH, undefined);
    const fence = (c: typeof plain) => [c?.tools, c?.allowedTools, c?.disallowedTools, c?.permissionMode];
    assert.deepEqual(fence(passing), fence(plain));
  });
  test("a Codex step's variables are the task's environment, beside the variables Nemia sets and never over them", async () => {
    const config = await filedWith("harness: codex\ncodex:\n  env:\n    SOME_HARNESS_SWITCH: '1'\n");
    assert.equal(config?.env?.SOME_HARNESS_SWITCH, '1');
    assert.ok(
      Object.keys(config?.env ?? {}).some((name) => name.startsWith('WF_')),
      'the step keeps the variables Nemia gives it',
    );
  });
});
