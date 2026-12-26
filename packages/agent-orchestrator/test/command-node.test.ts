/**
 * A command node (`run:`) as a run meets it, hired an agent whose closeout has fields of its own: the node is read with none of that
 * agent's session keys (harness, model, tools, output), so its exit alone judges it. Exit 0 is `verified`, and a run whose last node it is
 * ends `succeeded` with nothing unsigned; a non-zero exit is `failed`, never `unsigned`, and what a person is offered for it runs the
 * command again, naming its exit, rather than continuing a session it never had. Facts are asserted, never sentences.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`, with `WF_DEFAULT_FACTORY_STARTS` on it: its runs start in repositories no
 * factory holds.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { runsNow } from '../testing.ts';
import { teamCopy } from './team.ts';
import { staged, story } from './story.ts';
import { decidedOn, decisionOn } from './screens.ts';
import { linesOf, names } from './assessed.ts';
import { stepsNow } from './steps-now.ts';
import { Effect } from 'effect';
import { advanceRun, runObject, runWith, startRun, stepTry } from '../src/runner.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';
import { told } from './typed.ts';

const ROOT = scratch('wf-command-node-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined, WF_DEFAULT_FACTORY_STARTS: '1' };
const stage = staged({ runWith, main: told, engineOf, env: ENV });
const filesStore = runsNow(ROOT);

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/**
 * A run of `implement` then `file-notes`, a command node in the git place acting as `reviewer`, whose agent's closeout has fields of its
 * own, its frontmatter given `lines` besides: started, and ticked until the node is filed.
 */
const nodeFiled = async (lines = '') => {
  const dir = path.join(teamCopy(), 'notes');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\nagent: implementer\n---\nimplement it\n');
  fs.writeFileSync(
    path.join(dir, 'file-notes.md'),
    `---\nkind: command\nafter: implement\nplace: git\nagent: reviewer\n${lines}run: node notes.ts file\n---\n`,
  );
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  const run = await stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: dir, isolate: false }));
  await tick(run.id);
  stage.board().end(`${run.id}-implement`, 'succeeded', {
    closeout: SIGNED,
    usage: { costUsd: 1.25, inputTokens: 1000, outputTokens: 100 },
  });
  await tick(run.id);
  assert.ok(stage.board().tasks.has(`${run.id}-file-notes`), 'the node is filed once its parent signed off');
  return run.id;
};

/**
 * What the run page reads of the node `file-notes` of the run `id`: its current try, and its status as the run object serves it, with the
 * run's cost and tokens.
 */
const pageOf = async (id: string) => {
  const e = stage.board().e;
  const object = await stage.runWith(
    e,
    Effect.provideService(runObject(filesStore.runs.read(id), { memo: { said: new Map() } }), StoreRoot, ROOT),
  );
  assert.ok(!('unjudged' in object), 'the run is judged');
  const tried = await stage.runWith(e, Effect.provideService(stepTry(id, 'file-notes'), StoreRoot, ROOT));
  const { cost, tokens, steps } = object.status;
  return { tried, cost, tokens, status: steps.find((step) => step.name === 'file-notes') };
};

/** One pass of the tick over the run `id`, read through the store as the daemon reads it. */
const tick = (id: string) => stage.runWith(stage.board().e, advanceRun(filesStore.runs.read(id)));

describe('a command node that exits 0 ends its run', () => {
  const s = story(test);
  let id = '';
  s.test("the node is read with none of its agent's session keys, only the agent it acts as", async () => {
    id = await nodeFiled();
    const node = stepsNow(filesStore.runs.read(id), ROOT).find((step) => step.name === 'file-notes');
    assert.deepEqual(
      [node?.harness, node?.model, node?.effort, node?.context, node?.tools, node?.output, node?.permissionMode],
      [undefined, undefined, undefined, undefined, undefined, undefined, undefined],
    );
    assert.equal(node?.agent?.name, 'reviewer');
  });
  s.test('it exits 0: the run has succeeded, and nothing is unsigned', async () => {
    stage.board().end(`${id}-file-notes`, 'succeeded', { exitCode: 0, terminationMessage: '{"summary":"Filed 2 notes","filed":2}' });
    await tick(id);
    const d = (await decidedOn(stage, id)).decision;
    assert.equal(d.kind, 'awaiting');
    assert.deepEqual(d.kind === 'awaiting' ? [d.outcome, d.unsigned, d.failed] : d, ['succeeded', [], []]);
  });
  s.test("the run page reads the line its answer gave as the try's summary", async () => {
    const { tried, status } = await pageOf(id);
    assert.deepEqual([tried.closeout?.outcome, tried.closeout?.summary, status?.lastLine], ['done', 'Filed 2 notes', null]);
  });
  s.test("the run's cost and tokens are its one session's, exact: the node ran none", async () => {
    const { cost, tokens } = await pageOf(id);
    assert.deepEqual(cost, { usd: 1.25, measured: 1, unmeasured: 0, said: '$1.25' });
    assert.deepEqual([tokens?.measured, tokens?.unmeasured], [1, 0]);
  });
});

describe('a command node that exits non-zero is a failed command, offered its command again', () => {
  const s = story(test);
  let id = '';
  s.test('it exits 1: the run has failed on the node, which is not unsigned', async () => {
    id = await nodeFiled();
    stage.board().end(`${id}-file-notes`, 'failed', { exitCode: 1, printed: { stderr: 'notes: nothing to file\n' } });
    await tick(id);
    const d = (await decidedOn(stage, id)).decision;
    assert.deepEqual(d.kind === 'awaiting' ? [d.outcome, d.unsigned, d.failed] : d, ['failed', [], ['file-notes']]);
  });
  s.test("the run page reads its exit and the last line it printed as the step's last line, and no closeout", async () => {
    const { tried, status } = await pageOf(id);
    assert.deepEqual([tried.closeout, status?.lastLine], [null, 'exit 1: notes: nothing to file']);
  });
  s.test('what a person is offered for it runs the command again, naming its exit', async () => {
    const { decision } = await decisionOn(stage, id);
    const [stop, ...more] = 'blockers' in decision ? (decision.blockers ?? []) : [];
    assert.deepEqual([stop?.step, stop?.blocker.reason, more], ['file-notes', 'Failed', []]);
    assert.deepEqual(stop && linesOf(stop.blocker), [`nemia retry ${id} file-notes`]);
    names(stop?.blocker.message, 'exited 1');
    assert.equal(/session/.test(JSON.stringify(stop?.blocker)), false, 'a command node has no session to continue');
    const { feed } = await tick(id);
    const [said] = feed?.steps.find((step) => step.name === 'file-notes')?.blockers ?? [];
    const { reason, message, remedies } = stop.blocker;
    assert.deepEqual(said, { reason, message, remedy: remedies[0]?.name }, 'its line of the feed names the same reason and first fix');
  });
});

describe('a command node asks the memory its step names', () => {
  test("memoryRequest: is filed as its task's requests.memory, and a node that names none is filed with no resources", async () => {
    const asking = await nodeFiled('memoryRequest: 256Mi\n');
    assert.deepEqual(stage.board().tasks.get(`${asking}-file-notes`)?.spec.resources, { requests: { memory: '256Mi' } });
    const plain = await nodeFiled();
    assert.equal(stage.board().tasks.get(`${plain}-file-notes`)?.spec.resources, undefined);
  });
});
