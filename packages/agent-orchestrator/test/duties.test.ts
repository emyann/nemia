/**
 * A program's duty in a run's setup or teardown, over the pass, the teardown sweep and the Run door: a factory whose tree declares one
 * small program made for the test, `preview`, with a duty of each kind. A required setup duty holds a run and lets it start; an optional
 * one holds nothing; a teardown duty is asked once the run is due and its work saved, holds the worktree a day at most, and stays owed; a
 * late one names its program and the command that skips it; and a retry, a removed or renamed program and a restart leave each where it
 * should be. On the test place and the engine's stand-in, with the date moved by hand. Where a duty stands, whether it holds and who may
 * answer are proved (`contracts/run-duty.contract.ts`), as is where a teardown stands (`contracts/run-teardown.contract.ts`): here is
 * the wiring.
 */
import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { ConditionReason, isConditionReason } from 'objects';
import { scratch } from 'test-kit/scratch';
import { addFactoryAt, factoryText, plantFactory, runDoorAt, runRecord } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { dutyAnswered } from '../src/condition/duty.verb.ts';
import { treeDir, writeTreeWiring } from '../src/factory/applied/applied.store.ts';
import type { Program } from '../src/factory/factory.ts';
import type { RunsListed } from '../src/list/list.ts';
import { runObject } from '../src/object/run.verb.ts';
import { RunId } from '../src/record/record.model.ts';
import { runList } from '../src/run-list/run-list.verb.ts';
import { prune, retryRun, runWith as runEngine, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { teardownOnce } from '../src/teardown/teardown.verb.ts';
import { tickRun } from '../src/tick/tick.verb.ts';
import { names, refusedFor } from './assessed.ts';
import { staged } from './story.ts';
import { listedRow, stepRow, told } from './typed.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

let ROOT = '';
const ENV: { -readonly [K in keyof Env]: Env[K] } = {
  ...process.env,
  WF_VERIFY_REST: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: '1',
  WF_KEEP_WORKTREES: undefined,
};
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
const world = () => stage.place().world;

beforeEach(() => {
  ROOT = scratch('wf-duties-');
  ENV.WF_ROOT = ROOT;
  fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
});
afterEach(() => {
  vi.useRealTimers();
  ENV.WF_KEEP_WORKTREES = undefined;
});

/** The date moved `ms` on from now, by hand: no wait. */
const later = (ms: number) => {
  const at = new Date();
  at.setTime(at.getTime() + ms);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at);
};

/** What the engine's own pass answers here: nothing admitted, nothing started. */
const QUIET = { tasks: 0, actions: [], running: {}, views: [] };
const engine = () => Object.assign(stage.board().e, { tick: () => Effect.succeed(QUIET), tallied: undefined });

const SETUP = { condition: 'database', phase: 'setup', optional: false } as const;
const WARM = { condition: 'cache', phase: 'setup', optional: true } as const;
const GONE = { condition: 'preview-gone', phase: 'teardown', optional: false } as const;
type Duty = typeof SETUP | typeof WARM | typeof GONE;

/** The programs the factory's tree declares from now on. */
const declared = (programs: Readonly<Record<string, readonly Duty[]>>) =>
  writeTreeWiring(ROOT, 'mill', {
    workflows: ['one', 'notes'],
    hires: {},
    programs: Object.fromEntries(
      Object.entries(programs).map(([name, duties]) => [
        name,
        { run: 'node preview.ts', writes: ['ready', ...duties.map((d) => d.condition)], duties } satisfies Program,
      ]),
    ),
  });

/** A workflow `name` of one step, `implement`, in a place of the kind `place`. */
const workflow = (name: string, place: 'git' | 'folder') => {
  const dir = path.join(ROOT, 'flows', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), `---\nkind: step\nplace: ${place}\nagent: builder\n---\nimplement it\n`);
  fs.mkdirSync(path.join(ROOT, 'flows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'flows', 'agents', 'builder.md'), '---\nname: builder\ndescription: Builds.\n---\nYou build.\n');
  return dir;
};

/** A factory `mill` whose one program, `preview`, takes `duties`: how a run of it is started, on its repository or in a folder. */
const mill = (...duties: readonly Duty[]) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  world().repository(repo, { 'README.md': 'readme\n' });
  addFactoryAt(ROOT, { name: 'mill', volumes: [`${repo}:rw`] });
  const { workflows: _w, hires: _h, ...rest } = JSON.parse(factoryText(ROOT, 'mill') ?? '{}') as Record<string, unknown>;
  fs.mkdirSync(treeDir(ROOT, 'mill'), { recursive: true });
  declared({ preview: duties });
  plantFactory(ROOT, 'mill', JSON.stringify({ ...rest, template: { source: path.join(ROOT, 'template'), version: '1.0.0', params: {} } }));
  return {
    start: () => stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: workflow('one', 'git'), factory: 'mill' })),
    startInFolder: () => stage.runPlaced(startRun({ brief: 'a note', repo, workflowDir: workflow('notes', 'folder'), factory: 'mill' })),
  };
};

/** One pass of the store, and what it answered of run `id`. */
const pass = async (id: string) => {
  const { runs } = await stage.runWith(engine(), tickRun({ repo: ROOT }));
  const one = runs.find((a) => a.run.id === id);
  assert.ok(one, `${id} is in the pass`);
  return one;
};

/** One sweep of the teardown, after the passes that let a run at rest close its row, with what it said. */
const swept = async () => {
  await stage.runWith(engine(), tickRun({ repo: ROOT }));
  await stage.runWith(engine(), tickRun({ repo: ROOT }));
  return await stage.runWith(engine(), teardownOnce());
};

/** What the served object of run `id` says of it. */
const statusOf = async (id: string) => {
  const object = await stage.runWith(
    engine(),
    Effect.provideService(runObject(runRecord(ROOT, id), { memo: { said: new Map() } }), StoreRoot, ROOT),
  );
  assert.ok('status' in object, JSON.stringify(object));
  return object.status;
};

/** The duty `name` of run `id` as its object serves it. */
const dutyOf = async (id: string, name: string) => {
  const { setup, teardown } = await statusOf(id);
  const duty = [...setup, ...(teardown?.duties ?? [])].find((d) => d.name === name);
  assert.ok(duty, `${id} has the duty ${name}`);
  return duty;
};

/** The runs the list answers for `fieldSelector`, each with what it owes and where its teardown stands. */
const listed = async (fieldSelector: string) => (await stage.runWith(engine(), runList({ fieldSelector }))).items;

const PERSON = { kind: 'user', name: 'someone' } as const;
const programOf = (agent: string) => ({ kind: 'agent', agent, holds: 'program', factory: 'mill', run: null, step: null }) as const;

/** The duty `name` of run `id` answered, by the program `preview` unless `by` says another. */
const answered = (
  id: string,
  name: string,
  status: 'True' | 'False' | 'Unknown',
  by: ReturnType<typeof programOf> | typeof PERSON = programOf('preview'),
  tried = 1,
) => stage.runWith(engine(), dutyAnswered({ runId: id, duty: name, status, try: tried, message: 'as the test says', caller: by }));

/** The run's duties as their rows hold them. */
const rows = async (id: string) => await runDoorAt(ROOT, (door) => door.duties.of(RunId.read(id)));

/** `implement` of a run ended, a commit of its own on its branch: succeeded, or failed. */
const worked = async (id: string, phase: 'succeeded' | 'failed' = 'succeeded') => {
  const { workspace } = runRecord(ROOT, id).steps.implement ?? {};
  assert.ok(workspace, 'implement has a workspace');
  fs.writeFileSync(path.join(workspace, 'fix.ts'), 'export const fixed = true;\n');
  if (fs.existsSync(path.join(workspace, 'README.md'))) world().commit(workspace, 'add fix.ts');
  stage.board().settle(`${id}-implement`, phase, phase === 'succeeded' ? SIGNED : undefined);
  await pass(id);
  return workspace;
};

/** A run of `mill` with the teardown duty, ended, past its delay, and swept until the duty is asked. */
const askedAtTeardown = async () => {
  const { id } = await mill(GONE).start();
  await pass(id);
  const workspace = await worked(id);
  later(4 * DAY);
  await swept();
  await swept();
  assert.equal((await dutyOf(id, 'preview-gone')).reason, 'Asked');
  return { id, workspace };
};

test('a required setup duty holds a run, which files nothing and takes no slot, and lets it start by itself once it is done', async () => {
  const { start } = mill(SETUP);
  const { id } = await start();
  const held = await pass(id);
  assert.deepEqual([held.filed, held.status], [[], 'running']);
  assert.equal(runRecord(ROOT, id).steps.implement?.workspace, undefined, 'no worktree is made for a run that waits');
  const row = stepRow(listedRow((await stage.main(['ls', id])) as RunsListed, id), 'implement');
  assert.deepEqual([row.reason, 'on' in row && row.on], ['Waiting', 'setup']);
  names(row.message, 'preview', 'database');
  assert.deepEqual((await statusOf(id)).owes, ['database']);

  const beside = await start();
  await pass(beside.id);
  assert.equal((await dutyOf(beside.id, 'database')).reason, 'Asked', 'the one slot is free for a run beside it');

  await answered(id, 'database', 'True');
  assert.deepEqual((await pass(id)).filed, ['implement']);
  assert.deepEqual([(await dutyOf(id, 'database')).state, (await statusOf(id)).owes], ['done', []]);
});

test('an optional setup duty is asked and shown, and the first step is filed on the same pass', async () => {
  const { id } = await mill(WARM).start();
  assert.deepEqual((await pass(id)).filed, ['implement']);
  const duty = await dutyOf(id, 'cache');
  assert.deepEqual([duty.holder, duty.required, duty.state, duty.reason, duty.asked?.try], ['preview', false, 'pending', 'Asked', 1]);
});

test('an optional setup duty that is late offers nobody to go on without it, and none is late once its run has ended', async () => {
  const { id } = await mill(WARM).start();
  await pass(id);
  later(HOUR);
  const open = await dutyOf(id, 'cache');
  assert.equal(open.asked?.late, true);
  names(open.message, 'preview', `nemia condition ${id} cache --status True`);
  assert.ok(!open.message?.includes('go on without it'), open.message ?? '');
  await worked(id);
  await swept();
  const over = await dutyOf(id, 'cache');
  assert.deepEqual([over.asked?.late, (await statusOf(id)).owes], [false, []]);
  assert.ok(!over.message?.includes('--status'), over.message ?? '');
});

test('a run whose worktree was removed by hand is asked its teardown duty after its delay, and not before', async () => {
  const { id } = await mill(GONE).start();
  await pass(id);
  const workspace = await worked(id);
  fs.rmSync(workspace, { recursive: true });
  assert.ok(fs.existsSync(path.join(ROOT, 'worktrees', id)), 'the folder of its worktrees stands');
  await swept();
  assert.deepEqual([(await statusOf(id)).teardown?.reason, (await dutyOf(id, 'preview-gone')).reason], ['NotDue', 'NotAsked']);
  later(4 * DAY);
  await swept();
  assert.equal((await dutyOf(id, 'preview-gone')).reason, 'Asked');
});

test('a teardown duty is asked once the run is due and its work saved, and its worktree goes once it is answered', async () => {
  const { id } = await mill(GONE).start();
  await pass(id);
  const workspace = await worked(id);
  const { outcome } = await statusOf(id);
  await swept();
  assert.equal((await dutyOf(id, 'preview-gone')).reason, 'NotAsked', 'not while its delay runs');

  later(4 * DAY);
  fs.writeFileSync(path.join(workspace, 'fix.ts'), 'not on any branch\n');
  await swept();
  await swept();
  assert.deepEqual([(await statusOf(id)).teardown?.reason, (await dutyOf(id, 'preview-gone')).reason], ['Unsaved', 'NotAsked']);

  fs.writeFileSync(path.join(workspace, 'fix.ts'), 'export const fixed = true;\n');
  later(HOUR);
  await swept();
  await swept();
  assert.deepEqual([(await statusOf(id)).teardown?.reason, (await dutyOf(id, 'preview-gone')).reason], ['DutyAsked', 'Asked']);
  assert.ok(fs.existsSync(workspace), 'its worktree waits for the duty');
  const [{ status } = { status: undefined }] = await listed('status.owes=preview-gone');
  assert.deepEqual([status?.owes, status?.teardown?.reason], [['preview-gone'], 'DutyAsked'], 'the list says it as the run does');

  await answered(id, 'preview-gone', 'True');
  await swept();
  const after = await statusOf(id);
  assert.ok(!fs.existsSync(workspace), JSON.stringify(after.teardown));
  assert.deepEqual([after.teardown?.state, after.outcome, after.owes], ['done', outcome, []]);
});

test('a worktree waits a day at most for its duty, which stays owed and is done by an answer after that', async () => {
  const { id, workspace } = await askedAtTeardown();
  later(DAY + HOUR);
  await swept();
  await swept();
  assert.ok(!fs.existsSync(workspace));
  const { teardown, owes } = await statusOf(id);
  assert.deepEqual([teardown?.state, teardown?.reason, owes], ['owed', 'DutyOwed', ['preview-gone']]);
  assert.deepEqual(
    teardown?.duties.map((d) => [d.name, d.state]),
    [
      ['worktree', 'done'],
      ['preview-gone', 'pending'],
    ],
  );

  await answered(id, 'preview-gone', 'True');
  await swept();
  assert.deepEqual([(await statusOf(id)).teardown?.state, (await listed('status.owes=preview-gone')).length], ['done', 0]);
});

test('a teardown duty answered False leaves the outcome as it was, keeps the worktree and stays owed', async () => {
  const { id, workspace } = await askedAtTeardown();
  const { outcome } = await statusOf(id);
  await answered(id, 'preview-gone', 'False');
  await swept();
  const after = await statusOf(id);
  assert.deepEqual([after.outcome, after.owes, (await dutyOf(id, 'preview-gone')).state], [outcome, ['preview-gone'], 'failed']);
  assert.ok(fs.existsSync(workspace));
  later(HOUR);
  const { asked } = await dutyOf(id, 'preview-gone');
  const answer = (await rows(id)).find((duty) => duty.name === 'preview-gone')?.answer;
  assert.ok(answer?.message);
  assert.deepEqual(
    [asked?.late, asked?.message],
    [true, answer.message],
    'late, it still says why it failed, in the words of the answer alone',
  );
});

test('a duty not done an hour after it was asked says its program and the command that skips it, and the skip works', async () => {
  const { id } = await mill(SETUP).start();
  const { wakeAt } = await pass(id);
  assert.ok(wakeAt !== undefined, 'the pass comes back to it');
  assert.equal((await dutyOf(id, 'database')).asked?.late, false);
  later(HOUR);
  const late = await dutyOf(id, 'database');
  assert.deepEqual([late.asked?.late, late.asked?.message], [true, undefined]);
  names(late.message, 'preview', 'not running', `nemia condition ${id} database --status True`);
  const row = stepRow(listedRow((await stage.main(['ls', id])) as RunsListed, id), 'implement');
  names(row.message, 'preview', `nemia condition ${id} database --status True`);

  await answered(id, 'database', 'True', PERSON);
  assert.deepEqual((await pass(id)).filed, ['implement']);
  await answered(id, 'database', 'Unknown');
  assert.equal((await dutyOf(id, 'database')).state, 'done', 'what is done stays done');
});

test('a late teardown duty is warned of once while its words stand', async () => {
  const { id } = await askedAtTeardown();
  later(2 * HOUR);
  const first = (await swept()).said.filter((line) => line.includes(id));
  assert.equal(first.length, 1);
  names(first[0], 'preview', `nemia condition ${id} preview-gone --status True`);
  later(HOUR);
  assert.deepEqual((await swept()).said, []);
});

test('a retry inside the delay finds the worktree as it was, and no duty asked', async () => {
  const { id } = await mill(GONE).start();
  await pass(id);
  const workspace = await worked(id, 'failed');
  await swept();
  await stage.runWith(engine(), retryRun(id, 'implement', { mode: 'continue' }));
  await pass(id);
  assert.ok(fs.existsSync(path.join(workspace, 'fix.ts')));
  assert.deepEqual(
    (await rows(id)).map((d) => [d.mark, d.tries]),
    [['idle', 0]],
  );
});

test('a retry after a teardown duty was asked opens setup and teardown again, and an answer to the asking before is refused', async () => {
  const { id } = await mill(SETUP, GONE).start();
  await pass(id);
  await answered(id, 'database', 'True');
  await pass(id);
  await worked(id, 'failed');
  later(8 * DAY);
  await swept();
  assert.deepEqual(
    (await rows(id)).map((d) => d.mark),
    ['done', 'asked'],
  );

  await stage.runWith(engine(), retryRun(id, 'implement', { mode: 'continue' }));
  assert.deepEqual((await pass(id)).tried, []);
  assert.deepEqual(
    (await rows(id)).map((d) => [d.mark, d.tries]),
    [
      ['asked', 2],
      ['idle', 1],
    ],
  );
  await assert.rejects(answered(id, 'database', 'True'), refusedFor('Conflict', 'OtherTry'));
  await answered(id, 'database', 'True', undefined, 2);
  assert.deepEqual((await pass(id)).tried, ['implement']);

  stage.board().settle(`${id}-implement-try2`, 'failed');
  await pass(id);
  later(8 * DAY);
  await swept();
  assert.equal((await dutyOf(id, 'preview-gone')).asked?.try, 2);
});

test('a torn-down run that is retried is asked its setup duty again before its worktree is made', async () => {
  const { id } = await mill(SETUP).start();
  await pass(id);
  await answered(id, 'database', 'True');
  await pass(id);
  const workspace = await worked(id, 'failed');
  const done = await stage.runWith(engine(), prune(id, { yes: true, unmerged: true }));
  assert.equal(done.kind, 'pruned', done.refusal);
  await stage.runWith(engine(), retryRun(id, 'implement', { mode: 'continue' }));
  await pass(id);
  assert.ok(!fs.existsSync(workspace));
  assert.equal((await dutyOf(id, 'database')).asked?.try, 2);
  await answered(id, 'database', 'True', undefined, 2);
  assert.deepEqual((await pass(id)).tried, ['implement']);
  assert.ok(fs.existsSync(workspace));
});

test('an answer of the program that holds a duty gives a state it declares for it, as its other writes do; a person gives any, or none', async () => {
  const { id } = await mill(SETUP).start();
  await pass(id);
  const states = Schema.decodeSync(Schema.Record(Schema.String, Schema.Array(ConditionReason)))({ database: ['Creating', 'Created'] });
  writeTreeWiring(ROOT, 'mill', {
    workflows: ['one', 'notes'],
    hires: {},
    programs: { preview: { run: 'node preview.ts', writes: ['database'], states, duties: [SETUP] } },
  });
  const says = (status: 'True' | 'Unknown', reason: string | undefined, caller: ReturnType<typeof programOf> | typeof PERSON) =>
    stage.runWith(
      engine(),
      dutyAnswered({
        runId: id,
        duty: 'database',
        status,
        try: 1,
        message: 'as the test says',
        caller,
        ...(isConditionReason(reason) ? { reason } : {}),
      }),
    );
  await assert.rejects(says('Unknown', undefined, programOf('preview')), refusedFor('Invalid', 'FieldValueRequired'));
  await assert.rejects(says('Unknown', 'Testing', programOf('preview')), refusedFor('Invalid', 'FieldValueNotSupported'));
  assert.equal((await rows(id))[0]?.answer, null, 'nothing refused was written');
  await says('Unknown', 'Creating', programOf('preview'));
  assert.equal((await rows(id))[0]?.answer?.reason, 'Creating');
  assert.equal((await says('True', undefined, PERSON)).state, 'done');
});

test('a setup duty whose program is gone holds nothing, one whose factory does not read still holds, and a renamed program answers it', async () => {
  const { start } = mill(SETUP);
  const { id } = await start();
  await pass(id);
  fs.writeFileSync(path.join(treeDir(ROOT, 'mill'), 'factory.json'), '{ not json');
  assert.deepEqual((await pass(id)).filed, []);
  declared({ previews: [SETUP] });
  assert.deepEqual((await pass(id)).filed, []);
  assert.equal((await dutyOf(id, 'database')).holder, 'previews');
  await assert.rejects(answered(id, 'database', 'True'), refusedFor('Forbidden', 'Unwritten'));
  await answered(id, 'database', 'Unknown', programOf('previews'));
  declared({});
  assert.deepEqual((await pass(id)).filed, ['implement']);
  assert.equal((await dutyOf(id, 'database')).reason, 'HolderGone');
});

test('a teardown duty whose program is gone holds no worktree and stays owed until a person skips it', async () => {
  const { id, workspace } = await askedAtTeardown();
  declared({});
  await swept();
  later(HOUR);
  await swept();
  await swept();
  assert.ok(!fs.existsSync(workspace));
  const { teardown, owes } = await statusOf(id);
  assert.deepEqual([teardown?.reason, owes, (await dutyOf(id, 'preview-gone')).reason], ['DutyOwed', ['preview-gone'], 'HolderGone']);
  names(teardown?.message, `nemia condition ${id} preview-gone --status True`);
  await answered(id, 'preview-gone', 'True', PERSON);
  await swept();
  assert.equal((await statusOf(id)).teardown?.state, 'done');
});

test('a daemon that stops once a duty was asked leaves the next to finish it, asked when it was: a setup, and a teardown past its longest wait', async () => {
  const { id } = await mill(SETUP, GONE).start();
  await pass(id);
  const setupAt = (await dutyOf(id, 'database')).asked?.at;
  later(HOUR);
  await pass(id);
  assert.deepEqual([(await dutyOf(id, 'database')).asked, setupAt !== undefined], [{ at: setupAt, try: 1, late: true }, true]);
  await answered(id, 'database', 'True');
  await pass(id);
  const workspace = await worked(id);
  later(4 * DAY);
  await swept();
  const teardownAt = (await dutyOf(id, 'preview-gone')).asked?.at;
  later(DAY - HOUR);
  await swept();
  assert.ok(fs.existsSync(workspace), 'a day has not passed since it was asked');
  assert.equal((await dutyOf(id, 'preview-gone')).asked?.at, teardownAt);
  later(2 * HOUR);
  await swept();
  await swept();
  assert.ok(!fs.existsSync(workspace));
});

test('an answer to a teardown duty is no activity of the run, so its delay does not start again', async () => {
  const { id } = await askedAtTeardown();
  const activeAt = async () => (await runDoorAt(ROOT, (door) => door.runs.ended([id]))).map((row) => row.activeAt);
  const before = await activeAt();
  assert.equal(before.length, 1);
  await answered(id, 'preview-gone', 'False');
  assert.deepEqual(await activeAt(), before);
});

test('a run in a folder is asked its teardown duty after its delay, and is done once it is answered, on a server that keeps worktrees too', async () => {
  ENV.WF_KEEP_WORKTREES = '1';
  const { id } = await mill(GONE).startInFolder();
  await pass(id);
  await worked(id);
  await swept();
  assert.deepEqual([(await statusOf(id)).teardown?.reason, (await dutyOf(id, 'preview-gone')).reason], ['NotDue', 'NotAsked']);
  later(4 * DAY);
  await swept();
  await swept();
  assert.deepEqual([(await statusOf(id)).teardown?.reason, (await dutyOf(id, 'preview-gone')).reason], ['DutyOwed', 'Asked']);
  await answered(id, 'preview-gone', 'True');
  await swept();
  assert.equal((await statusOf(id)).teardown?.state, 'done');
});
