/**
 * The walk of a gate that asks a yes for each file a run's branch changes (`gate: { files }`), on the git place: a scratch repository and
 * store, `implement ⇄ review`, then `publish`, a command gated on the files under `docs/`, and `land` after it. The files are read from the
 * branch, whatever a closeout names; a yes is kept by path and content; and a no sends the work back through the loop.
 * An act that leaves a question open names it: the work sent back, and the loop ended as it stands.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { askNames, runRecord } from '../testing.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { TaskSpec } from 'agent-runtime';
import type { TaskPhase } from '../src/run.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM } from './team.ts';
import { promised } from './promised.ts';
import { refusedFor } from './assessed.ts';
import { Effect } from 'effect';
import { runGiven, runOver } from './placed.ts';
import { advanceRun, startRun, runWith as runEngine, gitPlaceLayer } from '../src/runner.ts';
import { APPROVE } from '../src/gate/commands.verb.ts';
import { CONDITION } from '../src/runner.ts';
import { RETRY } from '../src/retry/commands.verb.ts';
import type { StatusDetails } from 'objects';
import { decisionRead } from '../src/decide/decision.verb.ts';
import { roundOf } from '../src/run.ts';
import { actorOf, OWNER } from '../src/caller/index.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { filesAnsweredServed } from '../src/gate-files/gate-files.ts';
import { GATE_FILE } from '../src/gate-files/gate-file.verb.ts';
import { stepTries } from '../src/object/run.verb.ts';
import type { Env } from '../src/config/config.store.ts';
import { builtinGitPlace } from '../src/place/builtin.verb.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { placeOver, unreadBy } from './place-over.ts';

const ROOT = scratch('wf-gate-files-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined, WF_VERIFY_REST: '1' };
const runWith = runOver(runEngine, gitPlaceLayer, ENV);
const runPlaced = runGiven(gitPlaceLayer, ENV);

fs.cpSync(path.join(TEAM, 'agents'), path.join(ROOT, 'agents'), { recursive: true });
fs.cpSync(path.join(TEAM, 'skills'), path.join(ROOT, 'skills'), { recursive: true });
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

/** Files to write by path, or null to remove. */
type Files = Readonly<Record<string, string | null>>;

/** `files` written, or removed, in `dir` and committed. */
const commit = (dir: string, files: Files) => {
  for (const [name, text] of Object.entries(files)) {
    const at = path.join(dir, name);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    if (text === null) fs.rmSync(at);
    else fs.writeFileSync(at, text);
  }
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', Object.keys(files).join(' '));
};

/** A repository whose main holds two docs and a source file. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  git(repo, 'init', '-q', '-b', 'main');
  commit(repo, { 'docs/a.md': 'a\n', 'docs/b.md': 'b\n', 'add.ts': 'add\n' });
  return repo;
};

/**
 * An engine board a test settles by hand, as the story's stage: what each task was filed with, and every filing. `settle` takes a check's
 * exit code where it is given: a check settled with none did not finish (`exitVerdicts`). `list` views the tasks it is handed that were
 * filed. A check's stdout is empty unless a test gives it (`printed`), and an `Error` given in its place is what reading it throws.
 */
const board = () => {
  type Filed = { id: string; brief: string; cwd?: string; closeoutSchema?: object; config?: TaskSpec['config'] } & Record<string, unknown>;
  const tasks = new Map<string, { spec: Filed; phase: TaskPhase; closeout?: unknown; exitCode?: number; printed?: string | Error }>();
  const filings: string[] = [];
  const e = promised({
    view: async (id: string) => {
      const t = tasks.get(id);
      const settled = t && ['succeeded', 'failed', 'stopped'].includes(t.phase) ? t.phase : null;
      return {
        id,
        phase: t?.phase ?? 'pending',
        sessionId: t ? 's' : null,
        state: {
          brief: t?.spec.brief ?? '',
          closeoutSchema: t?.spec.closeoutSchema,
          settled,
          stopRequested: false,
          said: [],
          attempts:
            !t || t.phase === 'pending'
              ? []
              : [{ n: 1, ended: null, nativeId: `native-${id}`, closeout: t.closeout, exitCode: t.exitCode ?? null, usage: null }],
        },
      };
    },
    file: async (spec: Filed) => {
      filings.push(spec.id);
      tasks.set(spec.id, { spec, phase: 'pending' });
      return spec.id;
    },
    stop: async () => {},
    forget: async (ids: string[]) => ({
      forgotten: true,
      tasks: ids.map((taskId) => ({ taskId, journalBytes: 0, feedLines: 0, sessions: [] })),
    }),
    /** A check's verdict is its attempt's exit code (`exitVerdicts`); its log and streams say nothing of it. */
    logs: async () => '(no output yet)',
    output: async (id: string, stream: 'stdout' | 'stderr') => {
      const t = tasks.get(id);
      if (t?.printed instanceof Error) throw t.printed;
      return typeof t?.exitCode === 'number' ? (stream === 'stdout' ? (t.printed ?? '') : '') : undefined;
    },
    feed: async () => ({ entries: [], cursor: 0 }),
    list: async (ids?: readonly string[]) => ({
      views: await Promise.all((ids ?? [...tasks.keys()]).filter((id) => tasks.has(id)).map((id) => Effect.runPromise(e.view(id)))),
      unreadable: [],
    }),
  });
  const settle = (id: string, phase: TaskPhase, closeout?: unknown, exitCode?: number) =>
    Object.assign(tasks.get(id)!, { phase, closeout, exitCode });
  return { e, tasks, filings, settle };
};

const GATE = 'gate: { files: { paths: [docs/**], changes: [modified, removed] } }';

/**
 * `implement ⇄ review → publish → land`: `publish` is gated on each file modified or removed under `docs/`. `other` writes a step
 * another way or adds one, and takes away one it gives null.
 */
const gatedFolder = (other: Files = {}) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-gated-'));
  const files = {
    'WORKFLOW.md': '---\ndescription: A test workflow.\n---\n',
    'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n',
    'review.md': '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\nrounds: 3\n---\nreview it\n',
    'publish.md': '---\nkind: command\nplace: git\nagent: reviewer\nafter: review\nrun: "true"\n' + GATE + '\n---\n',
    'land.md': '---\nkind: command\nplace: git\nagent: reviewer\nafter: publish\nrun: "true"\n---\n',
    'review.schema.json': JSON.stringify({
      type: 'object',
      properties: { again: { type: 'boolean' } },
      required: ['again'],
      additionalProperties: false,
    }),
    ...other,
  };
  for (const [name, text] of Object.entries(files)) if (text !== null) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

/** The schema of a step whose closeout asks questions, and one it asks. */
const ASKING = JSON.stringify({
  type: 'object',
  properties: { open: { 'x-shape': 'questions', description: 'What is undecided.' } },
  required: ['open'],
  additionalProperties: false,
});
const WHERE = {
  title: 'Where?',
  body: 'Either.',
  options: [
    { label: 'here', meaning: 'This one.' },
    { label: 'there', meaning: 'The other.' },
  ],
  recommended: null,
  multiple: false,
};

const SIGNED = { outcome: 'done', summary: 'did the work', artifacts: [], needs: null };

/** A run of `gatedFolder(other)` with its first step filed, and what a walk does to it. */
async function started(other: Files = {}) {
  const repo = aRepo();
  const run = await runPlaced(startRun({ brief: 'change the docs', repo, workflowDir: gatedFolder(other) }));
  const { id } = run;
  const b = board();
  const { e, settle, tasks } = b;
  const record = () => runRecord(ROOT, id);
  const tick = () => runWith(e, advanceRun(record()));
  const work = () => record().steps.implement;
  const done = async (step: string, closeout: object = SIGNED) => {
    const { taskId } = record().steps[step];
    settle(taskId!, 'succeeded', closeout, 0);
    return tick();
  };
  const rework = async (files: Files) => {
    commit(work().workspace!, files);
    await done('implement');
    await done('review', { ...SIGNED, again: false });
    return done('publish');
  };
  const listed = async (gate = 'publish') => {
    const read = await runWith(e, decisionRead(id));
    const asked = 'decision' in read && 'gateFiles' in read.decision ? read.decision.gateFiles?.find((g) => g.step === gate) : undefined;
    return asked?.files.items.map((f) => `${f.change} ${f.path}`);
  };
  const shown = async () => {
    const read = await runWith(e, decisionRead(id));
    const asked = 'decision' in read && 'gateFiles' in read.decision ? read.decision.gateFiles : undefined;
    return asked?.flatMap((g) => (g.files.unasked ?? []).map((f) => `${f.change} ${f.path}`));
  };
  const kept = async () => {
    const read = await runWith(e, decisionRead(id));
    const asked =
      'decision' in read && 'gateFiles' in read.decision ? read.decision.gateFiles?.find((g) => g.step === 'publish') : undefined;
    return asked?.files.kept?.map((f) => f.path);
  };
  const approve = (given: Partial<Parameters<typeof APPROVE.handler>[0]> = {}) =>
    runWith(e, APPROVE.handler({ runId: id, step: 'publish', ...given }));
  const answers = async (step = 'publish') => (await runWith(e, stepTries(id, step))).tries.map((t) => t.filesAnswered ?? []);
  const readAt = async (address: string | null) => {
    if (address === null) return null;
    const url = new URL(address, 'http://nemia');
    const [name = '', , step = '', , , file = ''] = url.pathname.split('/').slice(3).map(decodeURIComponent);
    const read = await runWith(e, GATE_FILE.handler({ name, step, file, at: url.searchParams.get('at') ?? '' }));
    return 'file' in read ? Buffer.from(read.file).toString() : read;
  };
  const seen = async (step = 'publish') =>
    Promise.all(
      (await answers(step)).map((tried) =>
        Promise.all(
          tried.map((a) =>
            Promise.all(
              a.items.map(async (f) => [f.path, f.answer, f.message ?? null, await readAt(f.before), await readAt(f.after)] as const),
            ),
          ),
        ),
      ),
    );
  await tick();
  return { repo, id, e, tasks, settle, record, tick, work, done, rework, listed, shown, kept, approve, answers, seen };
}

/** A run whose `implement` committed `change`, reviewed, with `publish` done: at its gate, or past it. `rework` does it all again. */
async function reviewed(change: Files) {
  const run = await started();
  return { ...run, last: await run.rework(change) };
}

/** Whether a refusal says the state of the run is against what was asked. */
const conflicts = (err: { _tag?: string }) => err._tag === 'Conflict';

test('a modified file stops the run though no closeout names it, and once accepted the run goes on', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n', 'add.ts': 'add2\n', 'docs/new.md': 'n\n' });
  assert.equal(run.record().steps.land?.taskId ?? null, null, 'what follows the gate is not filed');
  assert.deepEqual(await run.listed(), ['modified docs/a.md'], 'neither a path nor a change the gate does not name');
  await run.approve({ files: [{ path: 'docs/a.md', answer: 'accept' }] });
  assert.deepEqual((await run.tick()).filed, ['land']);
});

test('a file the gate does not ask about is shown as not accepted: never accepted, declined with words, then asked about until a person accepts it', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/more.md': 'm\n', 'docs/new.md': 'n\n', 'add.ts': 'add2\n' });
  assert.deepEqual([await run.listed(), await run.shown()], [['modified docs/a.md'], ['added docs/more.md', 'added docs/new.md']]);
  const acceptFile = ['docs/a.md'];
  await assert.rejects(run.approve({ acceptFile: [...acceptFile, 'docs/new.md'] }), 'a yes to a file nobody is asked about');
  await assert.rejects(run.approve({ acceptFile, files: [{ path: 'docs/new.md', answer: 'decline' }] }), 'a no with no words');
  const back = await run.approve({ acceptFile, declineFile: ['docs/new.md=say it plainly'] });
  assert.deepEqual(back.sentBack, { step: 'implement', try: 2 });
  await run.tick();
  assert.ok(run.tasks.get(run.work().taskId!)!.spec.brief.includes('docs/new.md: say it plainly'));
  await run.rework({ 'docs/new.md': 'n2\n' });
  assert.deepEqual([await run.listed(), await run.shown()], [['added docs/new.md'], ['added docs/more.md']]);
  assert.equal((await run.approve()).notAccepted, 1, 'the answer says how many go on with no yes');
  assert.deepEqual((await run.tick()).filed, ['land']);
  const said = (await run.answers()).map((tried) => tried.map((a) => a.items.map((f) => [f.path, f.answer, f.message ?? null])));
  const first = [
    ['docs/a.md', 'accept', null],
    ['docs/new.md', 'decline', 'say it plainly'],
  ];
  assert.deepEqual(said, [[first], [[['docs/new.md', 'accept', null]]]], 'the record keeps each no, and no yes to the file shown');
});

/** `land` as an add-on that lands writes it: a wait on a condition, and no work of its own. */
const LAND = { 'land.md': '---\nkind: wait\nplace: git\nafter: publish\nwaitsFor: landed\n---\n' };

/** A run whose branch only adds a doc, past its gate, its landing under way; and the word that it has landed. */
const passed = async () => {
  const run = await started(LAND);
  await run.rework({ 'docs/new.md': 'n\n' });
  const said = { step: 'land', condition: 'landed', status: 'True' as const, try: 1, message: 'Merged.', caller: OWNER };
  const merged = () => git(run.repo, 'merge', '-q', '--no-ff', '-m', 'land', run.work().branch!);
  const landed = () => {
    merged();
    return runWith(run.e, CONDITION.handler({ runId: run.id, ...said }));
  };
  return { ...run, merged, landed };
};

describe('a gate that held nothing takes a no to a file it shows until the step after it is done', () => {
  const NO = { declineFile: ['docs/new.md=say it plainly'] };
  const wayOut = (refused: Promise<unknown>) =>
    refused.then(
      () => assert.fail('it was taken'),
      (err: { details: StatusDetails }) =>
        err.details.remedies?.flatMap((remedy) => ('acts' in remedy ? remedy.acts : []).map((act) => act.command)),
    );

  test('while the landing waits, the work goes back', async () => {
    const run = await passed();
    assert.deepEqual((await run.approve(NO)).sentBack, { step: 'implement', try: 2 });
    await run.tick();
    assert.equal(run.work().taskId, `${run.id}-implement-try2`);
    await run.rework({ 'docs/new.md': 'n2\n' });
    assert.deepEqual(await run.listed(), ['added docs/new.md']);
  });

  test('REFUSED once it is done: the files have landed', async () => {
    const run = await passed();
    await run.landed();
    await assert.rejects(run.approve(NO), refusedFor('Conflict', 'HandedOn', { kind: 'Run', name: run.id }));
    assert.equal(run.work().taskId, `${run.id}-implement`);
  });

  test('the files it shows are read by the decision of the running run, until they are merged', async () => {
    const run = await passed();
    assert.deepEqual([await run.listed(), await run.shown()], [[], ['added docs/new.md']]);
    run.merged();
    assert.equal(await run.shown(), undefined);
  });

  test('REFUSED once the branch is merged, its landing still waiting on its word', async () => {
    const run = await passed();
    run.merged();
    await assert.rejects(run.approve(NO), refusedFor('Conflict', 'HandedOn', { kind: 'Run', name: run.id }));
    assert.deepEqual(await wayOut(run.approve(NO)), ['inbox add'], 'what is merged is put right by new work');
  });

  test('REFUSED by the pass where the branch was merged in between, its landing still waiting on its word', async () => {
    const run = await passed();
    await run.approve(NO);
    run.merged();
    const pass = await run.tick();
    assert.deepEqual([pass.filed, pass.tried], [[], []]);
    assert.equal(run.work().taskId, `${run.id}-implement`, 'no work goes back');
    assert.match((await run.answers()).flat()[0]?.refused ?? '', /merged/);
  });

  test('REFUSED once the step after it is done with nothing merged, which no word calls merged', async () => {
    const run = await reviewed({ 'docs/new.md': 'n\n' });
    await run.done('land');
    await assert.rejects(run.approve(NO), refusedFor('Conflict', 'HandedOn', { kind: 'Run', name: run.id }));
    assert.deepEqual(await wayOut(run.approve(NO)), ['decide'], 'nothing is merged, so no new work is asked for');
  });

  test('REFUSED while a command after it is at work, which the work cannot go back under', async () => {
    const run = await reviewed({ 'docs/new.md': 'n\n' });
    assert.deepEqual(run.last.filed, ['land']);
    await assert.rejects(run.approve(NO), conflicts);
  });

  test('REFUSED by the pass that would file it where the step was done in between: the no is kept with why, never dropped', async () => {
    const run = await passed();
    await run.approve(NO);
    await run.landed();
    const pass = await run.tick();
    assert.deepEqual([pass.filed, pass.tried], [[], []]);
    assert.ok(pass.notes.some((note) => note.startsWith('publish')));
    assert.equal(run.work().taskId, `${run.id}-implement`, 'no work goes back');
    const [answer] = (await run.answers()).flat();
    assert.deepEqual(
      answer?.items.map((f) => [f.path, f.answer, f.message]),
      [['docs/new.md', 'decline', 'say it plainly']],
    );
    assert.ok(answer?.refused);
    assert.deepEqual(
      askNames(ROOT, run.id).filter((name) => name.includes('merge-')),
      ['done/merge-implement-2'],
      'the ask is spent',
    );
    const again = await run.tick();
    assert.deepEqual([again.filed, (await run.answers()).flat().length], [[], 1]);
  });
});

test('work sent back over a question names it, and an approval says its answer first', async () => {
  const run = await started({
    'publish.md': '---\nkind: step\nplace: git\nafter: review\noutput: publish.schema.json\n' + GATE + '\n---\npublish\n',
    'publish.schema.json': ASKING,
  });
  commit(run.work().workspace!, { 'docs/a.md': 'a2\n' });
  await run.done('implement');
  await run.done('review', { ...SIGNED, again: false });
  await run.done('publish', { ...SIGNED, open: [WHERE] });
  await assert.rejects(run.approve(), { _tag: 'Invalid' }, 'an approval over an open question is refused');
  const back = await run.approve({ declineFile: ['docs/a.md=say it plainly'] });
  assert.deepEqual([back.sentBack, back.unanswered], [{ step: 'implement', try: 2 }, ['Where?']]);
});

test('a loop ended over a question its last round asked names it', async () => {
  const run = await started({
    'review.md': '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\nrounds: 1\n---\nreview it\n',
    'review.schema.json': JSON.stringify({
      type: 'object',
      properties: { again: { type: 'boolean' }, open: { 'x-shape': 'questions', description: 'What is undecided.' } },
      required: ['again', 'open'],
      additionalProperties: false,
    }),
  });
  await run.done('implement');
  await run.done('review', { ...SIGNED, again: true, open: [WHERE] });
  const accepted = () => askNames(ROOT, run.id).some((name) => name.startsWith('accept-'));
  const gone = { ...run.e, view: (id: string) => (accepted() ? Effect.die(new Error('the engine is gone')) : run.e.view(id)) };
  const ended = await runWith(gone, APPROVE.handler({ runId: run.id, step: 'review', message: 'good enough' }));
  assert.ok(accepted(), 'the acceptance is written, and nothing asked of the engine after it can fail the answer');
  assert.deepEqual([ended.loop, ended.unanswered], [true, ['Where?']]);
});

test('a branch that changes no file the gate names meets no stop', async () => {
  const run = await reviewed({ 'add.ts': 'add2\n', 'docs/new.md': 'n\n' });
  assert.deepEqual(run.last.filed, ['land']);
});

test('one file accepted and one declined: the no goes to the step that made it with the words, then to the review, then the gate lists the reworked file alone, and no round is spent', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
  const round = roundOf(run.record(), 'review');
  const decided = { how: 'relayed', of: 'ann' } as const;
  const answer = await run.approve({ acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=say it plainly'], decided });
  assert.deepEqual(answer.sentBack, { step: 'implement', try: 2 });
  const { rounds } = await runWith(
    run.e,
    Effect.flatMap(RunDoor, (door) => door.asks.read(RunId.read(run.id))),
  );
  assert.deepEqual(
    rounds.map((ask) => ask.decided),
    [decided],
    'the send-back, read from the store, says whose decision it was',
  );
  await assert.rejects(run.approve(), 'nothing is approved while the work is on its way back');
  await run.tick();
  const { taskId } = run.work();
  assert.equal(taskId, `${run.id}-implement-try2`);
  const { brief } = run.tasks.get(taskId)!.spec;
  assert.ok(brief.includes('docs/b.md: say it plainly'), brief);
  assert.ok(!brief.includes('docs/a.md'), 'an accepted file is not named as one to change');
  assert.equal(run.record().steps.publish?.taskId ?? null, null, 'the gated step waits for the review of the rework');
  await run.rework({ 'docs/b.md': 'b3\n' });
  assert.equal(run.record().steps.review.taskId, `${run.id}-review-try2`, 'the review reads the rework first');
  assert.deepEqual(await run.listed(), ['modified docs/b.md']);
  assert.deepEqual(await run.kept(), ['docs/a.md'], 'the file accepted before is served apart');
  assert.equal(roundOf(run.record(), 'review'), round);
  await run.approve();
  assert.deepEqual((await run.tick()).filed, ['land'], 'approving whole is a yes to each file listed');
});

describe('the answers a gate of files was given are read off its tries, each with what it was for', () => {
  const saidOf = (answer: { at: string; actor?: unknown; message?: string; decided?: unknown } | undefined) => ({
    at: typeof answer?.at === 'string' && !Number.isNaN(Date.parse(answer.at)),
    actor: answer?.actor,
    message: answer?.message,
    decided: answer?.decided,
  });

  test('one accepted and one declined with words, once the work went back', async () => {
    const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
    const files = { acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=say it plainly'], message: 'almost' };
    const decided = { how: 'relayed', of: 'ann' } as const;
    await runWith(run.e, APPROVE.handler({ runId: run.id, step: 'publish', ...files, decided, caller: OWNER }));
    await run.tick();
    await run.rework({ 'docs/b.md': 'b3\n' });
    const [first] = (await run.answers())[0] ?? [];
    assert.deepEqual(saidOf(first), { at: true, actor: actorOf(OWNER), message: 'almost', decided });
    assert.deepEqual(await run.seen(), [
      [
        [
          ['docs/a.md', 'accept', null, 'a\n', 'a2\n'],
          ['docs/b.md', 'decline', 'say it plainly', 'b\n', 'b2\n'],
        ],
      ],
      [],
    ]);
  });

  test('each file keeps the sentence its step gave it then, though a later round says another', async () => {
    const run = await started();
    commit(run.work().workspace!, { 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
    const naming = (says: string) => ({ ...SIGNED, artifacts: [{ path: 'docs/b.md', says }] });
    const toTheGate = async (says: string) => {
      await run.done('implement', naming(says));
      await run.done('review', { ...SIGNED, again: false });
      await run.done('publish');
    };
    await toTheGate('Shorter.');
    await run.approve({ acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=say it plainly'] });
    await run.tick();
    commit(run.work().workspace!, { 'docs/b.md': 'b3\n' });
    await toTheGate('Plainer.');
    const read = await runWith(run.e, decisionRead(run.id));
    assert.ok('decision' in read && 'gateFiles' in read.decision);
    assert.deepEqual(
      read.decision.gateFiles?.flatMap((g) => g.files.items.map((f) => [f.path, f.says])),
      [['docs/b.md', 'Plainer.']],
    );
    await run.approve();
    assert.deepEqual(
      (await run.answers()).flat().map((a) => a.items.map((f) => [f.path, f.answer, f.says])),
      [
        [
          ['docs/a.md', 'accept', undefined],
          ['docs/b.md', 'decline', 'Shorter.'],
        ],
        [['docs/b.md', 'accept', 'Plainer.']],
      ],
    );
  });

  test('a no at a gate with no loop before it', async () => {
    const run = await started({
      'implement.md': `---\nkind: step\nplace: git\n${GATE}\n---\nimplement it\n`,
      'review.md': null,
      'publish.md': null,
      'land.md': '---\nkind: command\nplace: git\nagent: reviewer\nafter: implement\nrun: "true"\n---\n',
    });
    commit(run.work().workspace!, { 'docs/a.md': null });
    await run.done('implement');
    await run.approve({ step: 'implement', declineFile: ['docs/a.md=keep it'] });
    await run.tick();
    assert.deepEqual(await run.seen('implement'), [[[['docs/a.md', 'decline', 'keep it', 'a\n', null]]], []]);
  });

  test('a yes, once the branch is merged, its tip moved and its worktree gone', async () => {
    const run = await reviewed({ 'docs/a.md': 'a2\n' });
    await run.approve();
    const { branch, workspace } = run.work();
    git(run.repo, 'merge', '-q', '--no-ff', '--no-edit', branch!);
    git(workspace!, 'merge', '-q', '--ff-only', 'main');
    await run.tick();
    assert.deepEqual(await run.listed(), undefined, 'the gate holds nothing');
    assert.deepEqual(run.record().steps.publish.gateFiles?.owed, [], 'the list, read again, is empty');
    git(run.repo, 'worktree', 'remove', '--force', workspace!);
    assert.deepEqual(await run.seen(), [[[['docs/a.md', 'accept', null, 'a\n', 'a2\n']]]]);
  });

  test('a yes, then the file changed and a second yes: each answer reads its own content', async () => {
    const run = await reviewed({ 'docs/a.md': 'a2\n' });
    await run.approve({ decided: { how: 'own' } });
    commit(run.work().workspace!, { 'docs/a.md': 'a3\n' });
    await run.tick();
    await run.approve();
    assert.deepEqual(
      (await run.answers()).flat().map((a) => a.decided),
      [{ how: 'own' }, undefined],
      'the first, its approval spent, still says whose decision it was; the second did not say',
    );
    assert.deepEqual(await run.seen(), [[[['docs/a.md', 'accept', null, 'a\n', 'a2\n']], [['docs/a.md', 'accept', null, 'a\n', 'a3\n']]]]);
  });

  test('a yes written before answers were kept is read from the files last read', async () => {
    const run = await reviewed({ 'docs/a.md': 'a2\n' });
    await run.approve();
    const { gateFiles } = run.record().steps.publish;
    const [approval] = run.record().approvals ?? [];
    const { filesAnswer: _, ...former } = approval;
    const served = filesAnsweredServed({ ...run.record(), approvals: [former] }, 'publish', 1, former);
    assert.deepEqual(
      served.map((a) => [a.at, a.base, a.head, a.items.map((f) => [f.path, f.change, f.answer])]),
      [[former.at, gateFiles!.base, gateFiles!.head, [['docs/a.md', 'modified', 'accept']]]],
    );
  });
});

test('an accepted file changed again is asked again', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
  await run.approve({ acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=no'] });
  await run.tick();
  await run.rework({ 'docs/a.md': 'a3\n', 'docs/b.md': 'b3\n' });
  assert.deepEqual(await run.listed(), ['modified docs/a.md', 'modified docs/b.md']);
});

test('a removed file is asked, and once accepted is not asked again after a rework', async () => {
  const run = await reviewed({ 'docs/a.md': null, 'docs/b.md': 'b2\n' });
  assert.deepEqual(await run.listed(), ['removed docs/a.md', 'modified docs/b.md']);
  await run.approve({ acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=no'] });
  await run.tick();
  const last = await run.rework({ 'docs/b.md': 'b\n' });
  assert.deepEqual(last.filed, ['land'], 'the removal is accepted, and the other file is as the base has it: nothing is owed');
});

test('a file the base brought in by a merge is not asked about', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n' });
  commit(run.repo, { 'docs/b.md': "main's\n" });
  git(run.work().workspace!, 'merge', '-q', '--no-edit', 'main');
  await run.tick();
  assert.deepEqual(await run.listed(), ['modified docs/a.md']);
});

test('after the yes, a commit that touches no file listed keeps it, and one that changes an accepted file opens the gate for that file alone', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
  await run.approve();
  commit(run.work().workspace!, { 'add.ts': 'add3\n' });
  assert.deepEqual((await run.tick()).filed, ['land']);
  assert.equal(run.record().approvals?.length, 1, 'the approval stands');
  commit(run.work().workspace!, { 'docs/a.md': 'a3\n' });
  await run.tick();
  assert.deepEqual(await run.listed(), ['modified docs/a.md']);
  assert.equal(run.record().approvals?.length ?? 0, 0);
});

test('a send-back taken back before a tick files it leaves no yes behind, and the gate waits as it did', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
  await run.approve({ acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=no'] });
  assert.ok((await run.approve({ off: true })).takenBack);
  await run.tick();
  assert.equal(run.work().taskId, `${run.id}-implement`);
  assert.equal(run.record().steps.publish.filesAccepted, undefined);
  assert.deepEqual(await run.listed(), ['modified docs/a.md', 'modified docs/b.md']);
});

test.each(['continue', 'fresh'] as const)(
  'retrying the gated step with words, %s, is a no to each file listed, and goes to the step that made them',
  async (mode) => {
    const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
    const asked = await runWith(run.e, RETRY.handler({ runId: run.id, step: 'publish', mode, message: 'start over' }));
    assert.deepEqual([asked.step, asked.try], ['implement', 2]);
    await run.tick();
    const { brief } = run.tasks.get(run.work().taskId!)!.spec;
    for (const said of ['start over', 'docs/a.md', 'docs/b.md']) assert.ok(brief.includes(said), brief);
  },
);

test('a branch that cannot be read holds the gate and says why, takes no answer, and is read on the pass that can', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n' });
  const { branch } = run.work();
  const tip = git(run.repo, 'rev-parse', branch!);
  const workspace = run.work().workspace!;
  git(workspace, 'checkout', '-q', '--detach');
  commit(workspace, { 'docs/a.md': 'a3\n' });
  const orphan = git(run.repo, 'commit-tree', `${tip}^{tree}`, '-m', 'no history');
  git(run.repo, 'update-ref', `refs/heads/${branch}`, orphan);
  const held = await run.tick();
  assert.ok(
    held.notes.some((n) => n.startsWith('publish:')),
    held.notes.join('\n'),
  );
  assert.deepEqual(await run.listed(), []);
  await assert.rejects(run.approve(), conflicts);
  git(run.repo, 'update-ref', `refs/heads/${branch}`, tip);
  await run.tick();
  assert.deepEqual(await run.listed(), ['modified docs/a.md']);
});

test('REFUSED: a file declined while the approval stands; that taken back, the file declined and left as it was is listed again', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
  const decline = { acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=no'] };
  await run.approve();
  await assert.rejects(run.approve(decline), conflicts);
  assert.ok((await run.approve({ off: true })).takenBack);
  await run.approve(decline);
  await run.tick();
  await run.rework({ 'add.ts': 'add2\n' });
  assert.deepEqual(await run.listed(), ['modified docs/b.md']);
});

test('REFUSED: a retry with words, and a file declined, of a gate approved whose follower is filed: no work goes back', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n' });
  await run.approve();
  assert.deepEqual((await run.tick()).filed, ['land']);
  await run.done('land');
  await assert.rejects(runWith(run.e, RETRY.handler({ runId: run.id, step: 'publish', mode: 'continue', message: 'again' })), conflicts);
  await assert.rejects(run.approve({ declineFile: ['docs/a.md=no'] }), conflicts);
  await run.tick();
  assert.equal(run.work().taskId, `${run.id}-implement`);
});

test('a command after a step that works on a branch of its own asks about the files of that branch', async () => {
  const step = (after: string) => `---\nkind: step\nafter: ${after}\nplace: git\n---\nwork\n`;
  const run = await started({
    'fix.md': step('review'),
    'note.md': step('review'),
    'publish.md': `---\nkind: command\nplace: git\nagent: reviewer\nafter: fix\nrun: "true"\n${GATE}\n---\n`,
  });
  commit(run.work().workspace!, { 'docs/a.md': 'a2\n' });
  await run.done('implement');
  await run.done('review', { ...SIGNED, again: false });
  commit(run.record().steps.fix.workspace!, { 'docs/b.md': 'b2\n' });
  await run.done('fix');
  await run.done('publish');
  assert.deepEqual(await run.listed(), ['modified docs/a.md', 'modified docs/b.md']);
});

test('a gated session with no loop before it: the no is a try of its own, and after the rework the declined file alone is listed', async () => {
  const run = await started({
    'implement.md': `---\nkind: step\nplace: git\n${GATE}\n---\nimplement it\n`,
    'review.md': null,
    'publish.md': null,
    'land.md': '---\nkind: command\nplace: git\nagent: reviewer\nafter: implement\nrun: "true"\n---\n',
  });
  commit(run.work().workspace!, { 'docs/a.md': 'a2\n', 'docs/b.md': 'b2\n' });
  await run.done('implement');
  const said = { step: 'implement', acceptFile: ['docs/a.md'], declineFile: ['docs/b.md=no'] };
  assert.deepEqual((await run.approve(said)).sentBack, { step: 'implement', try: 2 });
  await run.tick();
  commit(run.work().workspace!, { 'docs/b.md': 'b3\n' });
  await run.done('implement');
  assert.deepEqual(await run.listed('implement'), ['modified docs/b.md']);
});

test('after the yes, a branch that moved opens the gate on a pass that could not read where the branches stand', async () => {
  const run = await reviewed({ 'docs/a.md': 'a2\n' });
  await run.approve();
  commit(run.work().workspace!, { 'docs/a.md': 'a3\n' });
  const unread = PlaceService.layer(placeOver(builtinGitPlace, { standing: () => unreadBy('standing', 'it was not heard') }));
  const pass = await runOver(runEngine, unread, ENV)(run.e, advanceRun(run.record()));
  assert.deepEqual(pass.filed, []);
  assert.deepEqual(await run.listed(), ['modified docs/a.md']);
});

describe('REFUSED as raced: an answer of a gate the run left between its read and its write sends nothing back', () => {
  type Started = Awaited<ReturnType<typeof started>>;

  const raced = <A, E>(
    run: Started,
    verb: () => Effect.Effect<A, E, Effect.Services<Parameters<typeof runWith>[1]>>,
    between: () => Promise<unknown>,
  ) =>
    runWith(
      run.e,
      Effect.gen(function* () {
        const real = yield* RunDoor;
        const write = (...args: Parameters<typeof real.asks.write>) => Effect.andThen(Effect.promise(between), real.asks.write(...args));
        return yield* verb().pipe(Effect.provideService(RunDoor, { ...real, asks: { ...real.asks, write } }));
      }),
    );

  const landed = async (run: Started) => {
    assert.deepEqual((await run.tick()).filed, ['land']);
    await run.done('land');
  };

  const refused = async (run: Started, answer: Promise<unknown>) => {
    await assert.rejects(answer, refusedFor('Conflict', 'Raced', { kind: 'Run', name: run.id }));
    assert.deepEqual(
      askNames(ROOT, run.id).filter((name) => !/^(done\/)?approve-/.test(name)),
      [],
      'no send-back waits',
    );
    const last = await run.tick();
    assert.deepEqual([last.filed, last.tried, last.looped], [[], [], []]);
    assert.equal(run.work().taskId, `${run.id}-implement`, 'the work is not filed again');
  };

  test('a retry of an approved gate of files, the next step filed and landed since', async () => {
    const run = await reviewed({ 'docs/a.md': 'a2\n' });
    await run.approve();
    const retry = () => RETRY.handler({ runId: run.id, step: 'publish', mode: 'continue', message: 'again' });
    await refused(
      run,
      raced(run, retry, () => landed(run)),
    );
  });

  test('a file declined, the gate approved and the next step landed since', async () => {
    const run = await reviewed({ 'docs/a.md': 'a2\n' });
    const decline = () => APPROVE.handler({ runId: run.id, step: 'publish', declineFile: ['docs/a.md=no'] });
    const between = async () => {
      await run.approve();
      await landed(run);
    };
    await refused(run, raced(run, decline, between));
  });

  test('a retry of an approved gate that lists no file, the next step filed and landed since', async () => {
    const run = await started({
      'implement.md': '---\nkind: step\nplace: git\ngate: true\n---\nimplement it\n',
      'review.md': null,
      'publish.md': null,
      'land.md': '---\nkind: command\nplace: git\nagent: reviewer\nafter: implement\nrun: "true"\n---\n',
    });
    await run.done('implement');
    await run.approve({ step: 'implement' });
    const retry = () => RETRY.handler({ runId: run.id, step: 'implement', mode: 'continue', message: 'again' });
    await refused(
      run,
      raced(run, retry, () => landed(run)),
    );
  });
});
