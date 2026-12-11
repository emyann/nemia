/**
 * A whole run on the test place: `implement → ship` from `startRun` to merged by hand, with
 * the session's commit and the person's merge done through the place's handle (`world`), and no git process started. A `git`
 * planted first on `PATH` records every call it is given, and its record is read empty.
 *
 * The engine is the runtime's stand-in, new for each test as the place is (`eachTest`), which the last two tests show.
 *
 * Its store is its own at `ROOT`, given as `ENV`.
 */
import { listRuns, runRecord } from '../testing.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testPlace } from '../place/memory/index.ts';
import { testEngine } from 'agent-runtime/testing';
import { eachTest, runGiven, runOver } from './placed.ts';
import { plantedGit } from './planted-git.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM, TEAM_DEV } from './team.ts';
import { advanceRun, approveRun, decideRun, startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { passStanding } from '../src/standing/standing.verb.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-stand-in-run-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const PLANTED = plantedGit(process.env);
process.env.PATH = PLANTED.env.PATH;

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);

fs.cpSync(path.join(TEAM, 'agents'), path.join(ROOT, 'agents'), { recursive: true });
fs.cpSync(path.join(TEAM, 'skills'), path.join(ROOT, 'skills'), { recursive: true });

/** `implement → ship`, the tests' team's gated last step with its `after:` on implement. */
const folder = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
  const ship = fs.readFileSync(path.join(TEAM_DEV, 'ship.md'), 'utf8');
  assert.match(ship, /^after: review$/m);
  fs.writeFileSync(path.join(dir, 'ship.md'), ship.replace(/^after: review$/m, 'after: implement'));
  return dir;
};

const SIGNED = { outcome: 'done', summary: 'did the work', artifacts: [], needs: null };
const MESSAGE = 'Add sub\n\nadd.ts exports sub beside add.\n';

test('a run from start to merged on the test place: the branch is for a person to merge, read merged once a pass has read where it stands, and no git process started', async () => {
  const { world } = stand();
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  const base = world.repository(repo, { 'add.ts': 'export const add = (a, b) => a + b;\n' });
  const b = engine();
  const e = engineOf(b.layer);

  const run = await runPlaced(startRun({ brief: 'add sub', repo, workflowDir: folder() }));
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['implement']);
  const work = runRecord(ROOT, run.id).steps.implement;
  assert.equal(fs.readFileSync(path.join(work.workspace!, 'add.ts'), 'utf8'), 'export const add = (a, b) => a + b;\n', 'a real folder');
  fs.appendFileSync(path.join(work.workspace!, 'add.ts'), 'export const sub = (a, b) => a - b;\n');
  const tip = world.commit(work.workspace!, 'add sub');
  b.settle(`${run.id}-implement`, 'succeeded', { closeout: SIGNED });
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  assert.deepEqual(b.filings, [`${run.id}-implement`, `${run.id}-ship`], 'the last step is filed once the work is done');
  b.settle(`${run.id}-ship`, 'succeeded', { closeout: { ...SIGNED, message: MESSAGE } });
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  await runWith(e, approveRun(run.id, 'ship', 'Merge it.'));
  await runPlaced(passStanding(listRuns(ROOT)));
  assert.equal((await runWith(e, decideRun(run.id))).decision.kind, 'awaiting', 'the branch is a person to merge, git unmoved');
  assert.equal(world.head(repo), base, 'nothing merges the result on its own');

  world.stage(repo, work.branch!);
  const head = world.commit(repo, MESSAGE.trim());
  assert.notEqual(head, base, 'the base branch has moved');
  assert.deepEqual(world.read(repo, head), { parents: [base, tip], message: MESSAGE.trim() }, 'a merge of the base and the result');
  assert.equal(
    fs.readFileSync(path.join(repo, 'add.ts'), 'utf8'),
    'export const add = (a, b) => a + b;\nexport const sub = (a, b) => a - b;\n',
    'the checkout holds the merged file',
  );
  await runPlaced(passStanding(listRuns(ROOT)));
  assert.equal((await runWith(e, decideRun(run.id))).decision.kind, 'merged');
  assert.deepEqual(PLANTED.said(), [], 'no git was asked anything');
});

test('the planted git counts a call: one git run by this test is one line of its record', () => {
  const before = PLANTED.said().length;
  execFileSync('git', ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.deepEqual(PLANTED.said().slice(before), ['--version']);
});

/** What the test before the one running now was given, and filed on it. */
const before: { engine?: ReturnType<typeof testEngine>; task?: string } = {};

test('the engine is new for each test: one test files a task, settles it at work and says a word to it', async () => {
  const b = engine();
  assert.equal(engine(), b, 'one engine for the whole test');
  const e = engineOf(b.layer);
  const task = await Effect.runPromise(e.file({ id: 'kept-by-one-test', brief: 'do it', cwd: ROOT }));
  b.settle(task, 'working');
  await Effect.runPromise(e.say(task, 'hello'));
  await Effect.runPromise(e.stop(task));
  assert.deepEqual([b.tasks.size, b.filings, b.said, b.stopped], [1, [task], [{ taskId: task, text: 'hello' }], [task]]);
  Object.assign(before, { engine: b, task });
});

test('and the test after it is given another, with no task, no filing and no word said', async () => {
  const b = engine();
  assert.ok(before.engine && before.task, 'the test before this one ran');
  assert.notEqual(b, before.engine);
  assert.deepEqual([b.tasks.size, b.filings, b.specs, b.said, b.stopped, b.forgets], [0, [], [], [], [], []]);
  assert.equal((await Effect.runPromise(engineOf(b.layer).view(before.task))).state.brief, '', 'the task filed before is not on it');
  assert.equal(before.engine.tasks.size, 1, 'and the first keeps its own');
});
