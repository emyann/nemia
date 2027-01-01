/**
 * A task held open that its step has left behind is closed by the pass, whatever moved the step on: a merge that moves a step past the
 * loop behind, a send-back from that step's gate, a round, and the send-back of a former release, which four finished runs of the live
 * store were left with. Nobody can answer such a task, so while it is open its run is never at rest and the conversions to the frozen
 * store wait on it. The record says on the try that it was set aside before the task is closed.
 *
 * Told through the daemon's own pass (`tickRun`) over the runtime itself (`heldEngine`), each on a store of its own, since a process
 * remembers the conversions of a store.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../place/memory/index.ts';
import { rewriteRun, runRecord } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { FROZEN_CONVERTED_KEY, HOME_CONVERTED_KEY } from '../src/frozen/frozen-keys.ts';
import { workflowFilesDigest, workflowFilesOf } from '../src/frozen/files.store.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { stepReading, triesIn, triesReading } from '../src/object/read.verb.ts';
import { mergeRun, runWith as runEngine, startRun } from '../src/runner.ts';
import { formerHomeOf, frozenDir } from '../src/store-files/paths.store.ts';
import { freshWorkingSet } from '../src/tick/working-set.verb.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { heldEngine } from './held-engine.ts';
import { runGiven, runOver } from './placed.ts';

const SIGNED = { outcome: 'done', summary: 'did the work', artifacts: [], needs: null };
const BLOCKED = { outcome: 'blocked', summary: 'it cannot land', artifacts: [], needs: 'may it land on a red base?' };

const LAND = '---\nkind: step\nafter: review\nplace: git\n---\nland it\n';
const LOOP = {
  'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n',
  'review.md': '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\nrounds: 3\n---\nreview it\n',
  'review.schema.json': JSON.stringify({
    type: 'object',
    properties: { again: { type: 'boolean' } },
    required: ['again'],
    additionalProperties: false,
  }),
};

/** A run of `files` started in a store of its own, its daemon's pass, and the runtime its sessions are signed on by hand. */
const stored = async (files: Record<string, string>) => {
  const root = scratch('wf-held-behind-');
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  const env: Env = { ...process.env, WF_ROOT: root, WF_MAX_CONCURRENT: '10000', WF_MAX_RUNS: undefined };
  const made = testPlace();
  const repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  made.world.repository(repo, {});
  const workflowDir = path.join(root, 'wf');
  fs.mkdirSync(workflowDir);
  for (const [name, text] of Object.entries({ 'WORKFLOW.md': '---\ndescription: A test workflow.\n---\n', ...files }))
    fs.writeFileSync(path.join(workflowDir, name), text);
  const runWith = runOver(runEngine, () => made.layer, env);
  const { id } = await runGiven(() => made.layer, env)(startRun({ brief: 'page the reads', repo, workflowDir }));
  const h = heldEngine(root, runWith);
  const workingSet = freshWorkingSet();
  const tick = () => runWith(h.e, tickRun({ repo: root, workingSet, verifyRest: true }));
  const stepOf = (step: string) => runRecord(root, id).steps[step];
  return {
    ...h,
    root,
    id,
    repo,
    world: made.world,
    runWith,
    tick,
    stepOf,
    view: (taskId: string) => Effect.runPromise(h.e.view(taskId)),
    /** `step`'s current task signed off with `closeout`, and the pass that reads it. */
    signs: async (step: string, closeout: object) => {
      h.sign(stepOf(step).taskId!, 1, closeout);
      return tick();
    },
  };
};
type Stored = Awaited<ReturnType<typeof stored>>;

/** `implement ⇄ review` handed on, and `land`, a step past the loop, signed off with `closeout`: its task waits for a word. */
const landWaits = async (land: string, closeout: object) => {
  const s = await stored({ ...LOOP, 'land.md': land });
  await s.tick();
  fs.writeFileSync(path.join(s.stepOf('implement').workspace!, 'fix.ts'), 'export const fixed = true;\n');
  await s.signs('implement', SIGNED);
  await s.signs('review', { ...SIGNED, again: false });
  await s.signs('land', closeout);
  await s.tick();
  const task = s.stepOf('land').taskId!;
  assert.equal((await s.view(task)).phase, 'input-required', 'held open, pass after pass');
  return { ...s, task };
};

/** The task `task` of `step`, left behind by `cause`, is closed unanswered and settled as it signed, and its try says it was set aside. */
const closedBehind = async (s: Stored, step: string, task: string, cause: string) => {
  const behind = s.stepOf(step);
  assert.notEqual(behind.taskId, task, 'the step has left it behind');
  assert.deepEqual(
    behind.tries?.map((t) => [t.taskId, t.cause]),
    [[task, cause]],
  );
  for (let n = 0; n < 3; n++) await s.tick();
  const { phase, state } = await s.view(task);
  assert.deepEqual([phase, state.closed, state.inputs.length], ['succeeded', true, 0], 'closed, settled as it signed, and never answered');
  const [aside] = s.stepOf(step).tries ?? [];
  assert.ok(aside?.setAside?.at && aside.setAside.message, 'its try says it was set aside, and why');
};

describe('a task held open that its step has left behind is closed by the pass', () => {
  test('a merge moves a step past the loop behind: its blocked task is closed, and once it settled no pass asks for it', async () => {
    const s = await landWaits(LAND, BLOCKED);
    s.world.branch(s.repo, 'main', { 'fix.ts': 'export const fixed = false;\n' });
    await s.runWith(s.e, mergeRun(s.id));
    await s.tick();
    await closedBehind(s, 'land', s.task, 'merge');

    const served = await s.runWith(
      s.e,
      Effect.gen(function* () {
        const at = yield* stepReading(runRecord(s.root, s.id));
        assert.ok('judged' in at, 'the run is judged');
        return triesIn(s.root, yield* triesReading(at, 'land'), 'land');
      }),
    );
    assert.equal(served[0]?.message, s.stepOf('land').tries?.[0]?.setAside?.message, 'who reads the run is told so on the try');

    const asked: string[] = [];
    for (const verb of ['view', 'list'] as const) {
      const ask = s.e[verb] as (...args: unknown[]) => unknown;
      Object.assign(s.e, {
        [verb]: (...args: unknown[]) => {
          if (JSON.stringify(args).includes(`"${s.task}"`)) asked.push(verb);
          return ask(...args);
        },
      });
    }
    for (let n = 0; n < 3; n++) await s.tick();
    assert.deepEqual(asked, ['list', 'list', 'list'], 'the one read a tick makes to judge the run as it is served, and none of the pass');
  });

  test('work sent back from the gate of a step past the loop: the task that waited there is closed', async () => {
    const s = await landWaits(LAND.replace('place: git', 'place: git\ngate: true'), SIGNED);
    await s.runWith(s.e, mergeRun(s.id, 'review', { message: 'name the flag --dry-run' }));
    await s.tick();
    await closedBehind(s, 'land', s.task, 'merge');
  });

  test('a round files the loop again over a close the engine refused: the task the looping step signed on is closed by a later pass', async () => {
    const s = await stored(LOOP);
    await s.tick();
    await s.signs('implement', SIGNED);
    const task = s.stepOf('review').taskId!;
    const { close } = s.e;
    const refusals: string[] = [];
    Object.assign(s.e, {
      close: (id: string) => {
        if (id !== task || refusals.length > 0) return close(id);
        refusals.push(id);
        return Effect.fail(Object.assign(new Error('its journal is held by another writer'), { exitCode: 2 }));
      },
    });
    await s.signs('review', { ...SIGNED, again: true });
    assert.deepEqual([refusals, (await s.view(task)).phase], [[task], 'input-required'], 'the seed: refused, and the round filed over it');
    await closedBehind(s, 'review', task, 'round');
  });
});

/** The old copies of the run `id` under its own folder, as a release before the frozen store wrote them, and its record naming its home. */
const oldCopies = (root: string, id: string) => {
  const own = path.join(root, 'runs', id);
  const record = runRecord(root, id);
  fs.cpSync(frozenDir(root, record.workflowFiles), path.join(own, 'workflow', record.workflowFiles!), { recursive: true });
  const staging = scratch('wf-held-behind-home-');
  fs.writeFileSync(path.join(staging, 'CLAUDE.md'), '# home\n');
  const homeFiles = workflowFilesDigest(workflowFilesOf(staging));
  const home = formerHomeOf(root, id, homeFiles);
  fs.mkdirSync(path.dirname(home), { recursive: true });
  fs.cpSync(staging, home, { recursive: true });
  for (const entry of fs.readdirSync(own, { recursive: true, withFileTypes: true }))
    if (entry.isDirectory()) fs.chmodSync(path.join(entry.parentPath, entry.name), 0o755);
  assert.ok(rewriteRun(root, { ...runRecord(root, id), homeFiles }));
  return () => ['workflow', 'home'].filter((name) => fs.existsSync(path.join(own, name)));
};

describe('a run left as the four of the live store were: a first try blocked and sent back by a former release, and a later one that succeeded', () => {
  for (const [how, budget] of [
    ['a step with a budget, whose earlier tries a pass reads', 'budget: 5\n'],
    ['a step with no budget, whose earlier tries no pass reads', ''],
  ] as const)
    test(`${how}: the task is closed and settles, the run's old copies go, and both conversions are recorded as done`, async () => {
      const s = await stored({ 'land.md': `---\nkind: step\nplace: git\n${budget}---\nland it\n` });
      const first = `${s.id}-land`;
      const second = `${first}-try2`;
      await s.pass(s.id);
      await s.pass(s.id);
      s.sign(first, 1, BLOCKED);
      await s.pass(s.id);
      await Effect.runPromise(s.e.file({ id: second, brief: 'land it', cwd: s.stepOf('land').workspace!, holdOpen: true }));
      const record = runRecord(s.root, s.id);
      const { tries: _, ...land } = record.steps.land;
      rewriteRun(s.root, { ...record, steps: { land: { ...land, taskId: second, tries: [{ taskId: first, cause: 'back' }] } } });
      await Effect.runPromise(s.e.tick());
      s.sign(second, 1, SIGNED);
      const left = oldCopies(s.root, s.id);
      const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(s.root)));
      const converted = async () =>
        Promise.all(
          [FROZEN_CONVERTED_KEY, HOME_CONVERTED_KEY].map(async (key) => (await Effect.runPromise(keyspace.docGet(key))) !== undefined),
        );

      await s.tick();
      assert.deepEqual(
        [left(), await converted()],
        [
          ['workflow', 'home'],
          [false, false],
        ],
        'both conversions wait on the task',
      );
      await closedBehind(s, 'land', first, 'back');
      await s.tick();
      assert.deepEqual([left(), await converted()], [[], [true, true]]);
      assert.equal(runRecord(s.root, s.id).homeFiles, undefined, "its home is the frozen store's");
    });
});
