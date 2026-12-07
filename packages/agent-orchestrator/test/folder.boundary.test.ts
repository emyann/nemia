/**
 * A run that needs no git repository: a team whose steps say `workspace: folder`, started, advanced, decided and forgotten from a
 * directory that is not a repository, with a `git` first on PATH that fails and writes down that it was asked. Every test ends by
 * reading that list: a folder run runs no git at all. The test's store is its own, at `ROOT`, given as `ENV`.

 *
 * What the tests hold, beyond their names:
 * - A folder run's folders live until `nemia delete runs`, not until its end (features.md, *Decided: a folder lives as long as
 * its run*): a run
 *   that ended on anything but success is written again in the folder it worked in. A try is filed there, a nudge continues a session
 *   tied to that directory, and what the first try left in it is what the second one works on.
 * - A folder team never reads a card's `repo:`, so a card filed with one is refused where it is written, in the words `nemia start --repo`
 *   is refused in; a card for a git team, and a card for a folder team with no repository, are filed.
 * - A card that already names a repository (written by hand, or before that refusal) cannot be edited from the board, so its start is
 *   not refused: the record has no repository, and the start says so, by hand and in the line a tick prints (`QueueStarted`).
 * - `nemia inbox queue <card> --workflow <w>` writes `workflow:` over the card's own, so it is judged as the card's writer is
 *   (`cardRepoRefusal`), taking it off the queue included (`queuedText`); a re-queue with no `--workflow` writes nobody's choice of team
 *   and is not refused, since refusing it would strand a card nobody can edit from the board.
 * - Every path a folder brief names is inside the step's folder and on disk: the run's inputs and the folders a fan-in waits on are
 *   copied in as the folder is made (`givenPlan`, `folderPlace.make`), because a `dontAsk` session is denied a read outside its fence
 *   with no prompt and carries on.
 * - `folderPlace.make` runs every time a step is filed, and a person's objection at a gate unfiles a step (`sentBack`) keeping its
 *   folder: the copy is replaced, never laid over the one before, or the step reads a file its parent has since deleted or renamed.
 * - The run makes no `given/` where a step has neither parent nor inputs, so a step's own file called `given` is work like any other
 *   (`folderFiles` lists it so) and reaches the step after it.
 * - `<folder>/given` is the run's to empty and write each time the step is filed: a link there is never followed, or the filing would
 *   remove and write wherever it points.
 */
import {
  cardKey,
  cardNames,
  cardText,
  dropRecord,
  keysUnder,
  plantRecord,
  recordText,
  runFolderNames,
  runKey,
  runRecord,
} from '../testing.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import type { Engine } from '../src/runtime-client.ts';
import { decisionOf } from './screens.ts';
import { promised } from './promised.ts';
import { runGiven, runOver } from './placed.ts';
import { storeGiven } from './config-given.ts';
import type { StoreRoot } from '../src/config/root.store.ts';
import type { StoreConfig } from '../src/config/config.store.ts';
import {
  advanceRun,
  artifactFiles,
  decideRun,
  isRepositoryRun,
  forgetRun,
  list,
  queueLine,
  retryRun,
  startRun,
  startQueued,
  runWith as runEngine,
  gitPlaceLayer,
} from '../src/runner.ts';
import * as verbs from '../src/runner.ts';
import { stepTaskId, type StepRecord } from '../src/run.ts';
import { builtinGitPlace, engine, START, type StartInput } from '../src/runner.ts';
import { factsOf, handled } from './typed.ts';
import type { Env } from '../src/config/config.store.ts';

/** `record` with its try moved behind and none in its place: the step unfiled, as a person's objection at its gate leaves it. */
const unfiled = (record: StepRecord) => {
  const { check, tries = [], taskId, handedOff: _, filesRead: __, ...rest } = record;
  const moved = taskId === null ? [] : [{ taskId, ...(check ? { check } : {}), cause: 'round' as const }];
  return { ...rest, taskId: null, tries: [...tries, ...moved] } satisfies StepRecord;
};

const ROOT = scratch('wf-folder-');
const NOT_A_REPO = path.join(ROOT, 'somewhere');
const TEAM = path.join(ROOT, 'workflows', 'note');
const GIT_ASKED = path.join(ROOT, 'git-asked');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
fs.mkdirSync(NOT_A_REPO, { recursive: true });
fs.mkdirSync(TEAM, { recursive: true });
fs.writeFileSync(path.join(TEAM, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(TEAM, 'write.md'), '---\nworkspace: folder\npermissionMode: dontAsk\nallow: Edit(**)\n---\nwrite the note\n');
fs.writeFileSync(path.join(TEAM, 'review.md'), '---\nworkspace: folder\npermissionMode: dontAsk\nafter: write\n---\nreview the note\n');
/**
 * A fan-in: two roots, `a` and `b`, working side by side in folders of their own, and `c` that waits on both, the shape `folderPlace`
 * promises and the shipped `note` chain never meets; then `d`, which continues c's session, the `note` chain's shape: it works in c's
 * folder and is given nothing of its own, so its brief's `given/inputs` is true only because c's copy is in there.
 */
const FAN = path.join(ROOT, 'workflows', 'fan');
fs.mkdirSync(FAN, { recursive: true });
fs.writeFileSync(path.join(FAN, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(FAN, 'a.md'), '---\nworkspace: folder\npermissionMode: dontAsk\nallow: Edit(**)\n---\nwrite side a\n');
fs.writeFileSync(path.join(FAN, 'b.md'), '---\nworkspace: folder\npermissionMode: dontAsk\nallow: Edit(**)\n---\nwrite side b\n');
fs.writeFileSync(
  path.join(FAN, 'c.md'),
  '---\nworkspace: folder\npermissionMode: dontAsk\nallow: Edit(**)\nafter: a, b\n---\nput the two together\n',
);
fs.writeFileSync(
  path.join(FAN, 'd.md'),
  '---\nworkspace: folder\npermissionMode: dontAsk\nallow: Edit(**)\nafter: c\n---\nread it once more\n',
);
/** Three files a person hands the run with `nemia start --input`: a PNG of one pixel, a `.png` that is no picture, and a text. */
const GIVEN_FILES = path.join(ROOT, 'given-files');
fs.mkdirSync(GIVEN_FILES, { recursive: true });
const MOCK_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0,
]);
fs.writeFileSync(path.join(GIVEN_FILES, 'mock.png'), MOCK_PNG);
fs.writeFileSync(path.join(GIVEN_FILES, 'flat.png'), 'PNG');
fs.writeFileSync(path.join(GIVEN_FILES, 'brief notes.md'), '# what the tides do\n');

/** A team that works on a repository, to hold the refusals apart: a card for it keeps the repository it names. */
const GIT_TEAM = path.join(ROOT, 'workflows', 'change');
fs.mkdirSync(GIT_TEAM, { recursive: true });
fs.writeFileSync(path.join(GIT_TEAM, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(GIT_TEAM, 'implement.md'), '---\nplace: git\n---\nmake the change\n');
/** The teams by name where a card started from `NOT_A_REPO` looks: a card names its workflow, never its folder's path. */
const BY_NAME = path.join(NOT_A_REPO, 'workflows');
fs.symlinkSync(path.join(ROOT, 'workflows'), BY_NAME);

/** Where a `git` that refuses and says so is put, first on PATH: anything that reaches for git during a folder run is written down. */
const BIN = path.join(ROOT, 'bin');
fs.mkdirSync(BIN);
fs.writeFileSync(
  path.join(BIN, 'git'),
  `#!/bin/sh\necho "$*" >> ${JSON.stringify(GIT_ASKED)}\necho "fatal: not a git repository" >&2\nexit 128\n`,
  { mode: 0o755 },
);
process.env.PATH = `${BIN}${path.delimiter}${process.env.PATH}`;
const gitAsked = () => (fs.existsSync(GIT_ASKED) ? fs.readFileSync(GIT_ASKED, 'utf8').trim().split('\n') : []);

const ENV: Env = { ...process.env, WF_ROOT: ROOT };

/** Run `id`'s decision over this file's store, `ENV`, on the git place, as the api reads it (`decisionOf`). */
const decisionAt = (e: Engine, id: string) => decisionOf(e, id, { place: builtinGitPlace, env: ENV });
/** The one command a folder run's decision offers: `nemia delete runs`, which forgets it with its folders. */
const forgetOffered = (id: string) => [
  { label: 'forget it', command: `nemia delete runs/${id}`, said: 'forgets the run with its folders and files', step: null },
];
/** An inbox verb run at this test's store root, as `nemia` gives it one: its answer, or its refusal thrown. */
const atRoot = <A, E>(program: Effect.Effect<A, E, StoreRoot | StoreConfig>) => Effect.runSync(storeGiven(ROOT, ENV)(program));
const addToInbox = (opts: Parameters<typeof verbs.addToInbox>[0]) => atRoot(verbs.addToInbox(opts));
const queueInInbox = (...args: Parameters<typeof verbs.queueInInbox>) => atRoot(verbs.queueInInbox(...args));
const runWith = runOver(runEngine, gitPlaceLayer, ENV);
const runPlaced = runGiven(gitPlaceLayer, ENV);

/** `nemia start` on its entry's handler, as the api calls it once the client has sent what it read: the run started, or its refusal. */
const started = async (input: StartInput) => factsOf(await handled(START, input, { e: engine(ENV), place: builtinGitPlace, env: ENV }));

const SIGNED = { outcome: 'done', summary: 'wrote it', artifacts: ['note.md'], needs: null };

/** A closeout that names no file: a step that wrote no `note.md` names none, since a named file the run does not have refuses it. */
const WROTE_NONE = { ...SIGNED, artifacts: [] };

/** Just enough engine: what each task is doing and how it signed off, and every task's spec as it was filed. */
const board = () => {
  const tasks = new Map<
    string,
    { spec: { id: string; brief: string; cwd: string; config?: { mounts?: { path: string }[] } }; phase: string; closeout?: unknown }
  >();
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
          settled,
          stopRequested: false,
          said: [],
          attempts:
            !t || t.phase === 'pending'
              ? []
              : [
                  {
                    n: 1,
                    ended: null,
                    nativeId: `native-${id}`,
                    closeout: t.closeout,
                    exitCode: null,
                    usage: null,
                    startedAt: '2026-09-19T10:00:00Z',
                    spawnedAt: null,
                    endedAt: null,
                    reason: null,
                  },
                ],
        },
      };
    },
    /**
     * Each of `ids` the board has filed, viewed as `view` views it, as the engine's `list` answers: the judgement reads the run through
     * it. `promised` calls each method on the fake, so `this` is the fake.
     */
    async list(this: { view: (id: string) => Promise<unknown> }, ids: string[]) {
      return { views: await Promise.all(ids.filter((id) => tasks.has(id)).map((id) => this.view(id))), unreadable: [] };
    },
    file: async (spec: { id: string; brief: string; cwd: string }) => {
      tasks.set(spec.id, { spec, phase: 'pending' });
      return spec.id;
    },
    stop: async () => {},
    forget: async (ids: string[]) => ({
      forgotten: true,
      tasks: ids.map((taskId) => ({ taskId, journalBytes: 0, feedLines: 0, sessions: [] })),
    }),
    logs: async () => '',
    feed: async () => ({ entries: [], cursor: 0 }),
  });
  const settle = (id: string, phase: string, closeout?: unknown) => {
    tasks.set(id, { ...tasks.get(id)!, phase, closeout });
  };
  return { e, tasks, settle };
};

const rejection = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (err) {
    return { message: (err as Error).message, exitCode: (err as { exitCode?: unknown }).exitCode };
  }
  assert.fail('it was not refused');
};

test('a folder team starts from a directory that is no repository, and its record has a place and no git', async () => {
  const run = await runPlaced(startRun({ brief: 'a note on tides', repo: NOT_A_REPO, workflowDir: TEAM }));
  const record = runRecord(ROOT, run.id);
  assert.deepEqual(record.place, { kind: 'folder' });
  assert.equal(record.workspace, path.join(ROOT, 'runs', run.id, 'work'));
  for (const key of ['repo', 'baseRef', 'branch', 'isolate'] as const)
    assert.equal(key in record, false, `${key} is not on a folder run's record`);
  assert.deepEqual(record.steps, { write: { taskId: null }, review: { taskId: null } });
  assert.deepEqual(gitAsked(), []);
});

test('a folder team refuses --repo, --no-worktree and --after a run that is not there, before anything is written', async () => {
  const before = [...runFolderNames(ROOT), ...keysUnder(ROOT, '/registry/runs/')].sort();
  const named = await rejection(() => runPlaced(startRun({ brief: 'x', repo: NOT_A_REPO, repoNamed: true, workflowDir: TEAM })));
  assert.equal(named.exitCode, 2);
  assert.match(named.message, /^--repo .*: this workflow's steps say `place: folder`/);
  assert.match(named.message, /Start it without --repo/);

  const inPlace = await rejection(() => runPlaced(startRun({ brief: 'x', repo: NOT_A_REPO, workflowDir: TEAM, isolate: false })));
  assert.equal(inPlace.exitCode, 2);
  assert.match(inPlace.message, /^--no-worktree: this workflow's steps say `place: folder`/);

  const waiting = await rejection(() => runPlaced(startRun({ brief: 'x', repo: NOT_A_REPO, workflowDir: TEAM, after: ['some-run-a1b2'] })));
  assert.equal(waiting.exitCode, 2);
  assert.ok(waiting.message.startsWith('--after some-run-a1b2: '), waiting.message);
  assert.ok(waiting.message.includes('no run some-run-a1b2'), waiting.message);

  assert.deepEqual([...runFolderNames(ROOT), ...keysUnder(ROOT, '/registry/runs/')].sort(), before, 'nothing was written');
  assert.deepEqual(gitAsked(), []);
});

test("REFUSED: a folder team whose agent is given the git place's skill, which has no repository to act on — before anything is written", async () => {
  const team = path.join(ROOT, 'workflows', 'gitted-note');
  fs.mkdirSync(team, { recursive: true });
  fs.writeFileSync(path.join(team, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'clerk.md'), '---\ndescription: Writes notes.\nskills: git\n---\nWrite.\n');
  fs.writeFileSync(path.join(team, 'write.md'), '---\nworkspace: folder\nagent: clerk\n---\nwrite the note\n');
  const before = [...runFolderNames(ROOT), ...keysUnder(ROOT, '/registry/runs/')].sort();
  const refused = await rejection(() => runPlaced(startRun({ brief: 'x', repo: NOT_A_REPO, workflowDir: team })));
  assert.equal(refused.exitCode, 2);
  assert.ok(refused.message.startsWith('write: its agent is given the skill `git`'), refused.message);
  assert.ok(refused.message.includes('`place: folder`'), refused.message);
  assert.match(refused.message, /Take `git` off the agent's `skills:`/);
  assert.deepEqual([...runFolderNames(ROOT), ...keysUnder(ROOT, '/registry/runs/')].sort(), before, 'nothing was written');
  assert.deepEqual(gitAsked(), []);
});

test("a folder team whose agent is given one of Nemia's builtin skills starts: it acts on no repository, and is found by name", async () => {
  const team = path.join(ROOT, 'workflows', 'grilled-note');
  fs.mkdirSync(team, { recursive: true });
  fs.writeFileSync(path.join(team, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'asker.md'), '---\ndescription: Asks.\nskills: grilling\n---\nAsk.\n');
  fs.writeFileSync(path.join(team, 'ask.md'), '---\nworkspace: folder\nagent: asker\n---\nask about the note\n');
  const run = await runPlaced(startRun({ brief: 'x', repo: NOT_A_REPO, workflowDir: team }));
  assert.ok(runRecord(ROOT, run.id), 'started: a skill no place had would refuse the start');
  assert.deepEqual(gitAsked(), []);
});

test('a folder run started --after another folder run waits for it, and files its roots once that run has succeeded, with no git asked', async () => {
  const solo = path.join(ROOT, 'workflows', 'solo');
  fs.mkdirSync(solo, { recursive: true });
  fs.writeFileSync(path.join(solo, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(solo, 'write.md'), '---\nworkspace: folder\npermissionMode: dontAsk\nallow: Edit(**)\n---\nwrite the note\n');
  const parent = await runPlaced(startRun({ brief: 'the first note', repo: NOT_A_REPO, workflowDir: solo }));
  const child = await runPlaced(startRun({ brief: 'the second note', repo: NOT_A_REPO, workflowDir: solo, after: [parent.id] }));
  assert.deepEqual(runRecord(ROOT, child.id).after, [parent.id]);
  const { e, settle } = board();
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, parent.id)))).filed, ['write']);
  assert.deepEqual(
    (await runWith(e, advanceRun(runRecord(ROOT, child.id)))).filed,
    [],
    'nothing of the child is filed while its parent works',
  );
  settle(`${parent.id}-write`, 'succeeded', WROTE_NONE);
  await runWith(e, advanceRun(runRecord(ROOT, parent.id)));
  assert.deepEqual(
    (await runWith(e, advanceRun(runRecord(ROOT, child.id)))).filed,
    ['write'],
    'its parent has succeeded: its roots are filed',
  );
  assert.deepEqual(gitAsked(), []);
});

test('a git team is still a repository run: from a directory that is no repository, it is refused by git', async () => {
  const GIT_TEAM = path.join(ROOT, 'workflows', 'plain');
  fs.mkdirSync(GIT_TEAM, { recursive: true });
  fs.writeFileSync(path.join(GIT_TEAM, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(GIT_TEAM, 'write.md'), '---\nplace: git\n---\nwrite the note\n');
  await assert.rejects(async () => await runPlaced(startRun({ brief: 'x', repo: NOT_A_REPO, workflowDir: GIT_TEAM })));
  assert.ok(gitAsked().length > 0, 'a git team asks git');
  fs.rmSync(GIT_ASKED, { force: true });
});

test('a folder run advances, is decided and is forgotten with no git: each step works in its folder, the next continues it, and nemia delete runs takes it all', async () => {
  const run = await runPlaced(startRun({ brief: 'a note on tides', repo: NOT_A_REPO, workflowDir: TEAM }));
  const { e, tasks, settle } = board();

  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['write']);
  const write = tasks.get(`${run.id}-write`)!.spec;
  const writeFolder = path.join(ROOT, 'runs', run.id, 'work', 'write');
  assert.equal(write.cwd, writeFolder);
  assert.ok(fs.statSync(writeFolder).isDirectory(), 'made before the step is filed');
  assert.equal(
    fs.existsSync(path.join(writeFolder, 'given')),
    false,
    'a run given no inputs whose steps are a chain is given nothing: nothing to copy, nothing made',
  );
  assert.doesNotMatch(write.brief, /\bgit\b|branch|commit/i);
  fs.writeFileSync(path.join(writeFolder, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(writeFolder, 'note.md'), '# Tides\n');

  settle(`${run.id}-write`, 'succeeded', SIGNED);
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['review']);
  assert.equal(
    fs.readFileSync(path.join(ROOT, 'runs', run.id, 'artifacts', 'write', 'note.md'), 'utf8'),
    '# Tides\n',
    "collected at the hand-off, as on a repository run, into the step's own files directory",
  );
  assert.equal(tasks.get(`${run.id}-review`)!.spec.cwd, writeFolder, "a chain continues its parent's folder");
  assert.equal(runRecord(ROOT, run.id).steps.review?.branch, undefined);

  settle(`${run.id}-review`, 'succeeded', { ...SIGNED, artifacts: [] });
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  const decided = await runWith(e, decideRun(run.id));
  assert.equal(decided.decision.kind, 'awaiting');
  assert.deepEqual(decided.decision.kind === 'awaiting' && [decided.decision.branches, decided.decision.direct], [[], false]);
  assert.deepEqual([decided.standings, decided.toDecide], [[], undefined]);
  const listed = await runWith(e, list(e, runRecord(ROOT, run.id)));
  assert.deepEqual(
    listed.steps.map((s) => s.branch),
    [null, null],
    'no branch to list',
  );

  const read = await decisionAt(e, run.id);
  assert.deepEqual(
    [isRepositoryRun(read.run), read.run.workspace],
    [false, path.join(ROOT, 'runs', run.id, 'work')],
    'the decision says where the work is: in folders, with no git repository, a folder per step',
  );
  assert.deepEqual('commands' in read.decision && read.decision.commands, forgetOffered(run.id), 'and the one command there is');
  assert.doesNotMatch(JSON.stringify(read.decision), /\bgit (-C|merge|branch|diff)/, 'and no git command');

  const forgot = await runWith(e, forgetRun(run.id));
  assert.equal(forgot.kind, 'forgotten');
  assert.equal(forgot.folder, true);
  assert.equal(fs.existsSync(path.join(ROOT, 'runs', run.id)), false, 'its folders went with it');
  assert.equal(recordText(ROOT, runKey(run.id)) !== undefined, false);
  assert.deepEqual(
    [forgot.removed, forgot.gone, forgot.handedOff, forgot.branches],
    [[], [], [], []],
    'a folder run, whose steps worked in its own directory: no worktrees, no branches',
  );
  assert.deepEqual(gitAsked(), [], 'and nothing asked git');
});

test("a folder run's folder outlives its end: a run that ended blocked is tried again in the folder its step left, with the step's work still in it", async () => {
  const run = await runPlaced(startRun({ brief: 'a note on tides', repo: NOT_A_REPO, workflowDir: TEAM }));
  const { e, tasks, settle } = board();
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['write']);
  const writeFolder = path.join(ROOT, 'runs', run.id, 'work', 'write');
  fs.writeFileSync(path.join(writeFolder, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(writeFolder, 'note.md'), '# Tides\n');

  settle(`${run.id}-write`, 'succeeded', { ...SIGNED, outcome: 'blocked', needs: 'which tides?' });
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  const ended = (await runWith(e, decideRun(run.id))).decision;
  assert.deepEqual(ended.kind === 'awaiting' && ended.outcome, 'waiting', JSON.stringify(ended));

  await runWith(e, retryRun(run.id, 'write', { mode: 'continue', message: 'the ocean ones' }));
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).tried, ['write']);
  const again = tasks.get(stepTaskId(runRecord(ROOT, run.id), 'write', 2));
  assert.ok(again, 'the try is filed');
  assert.equal(again.spec.cwd, writeFolder, 'in the folder the first try worked in');
  assert.equal(fs.readFileSync(path.join(writeFolder, 'note.md'), 'utf8'), '# Tides\n', 'which still holds what it wrote');
  assert.deepEqual(gitAsked(), []);
});

test('nemia start from a directory that is no repository: a folder team starts, and --repo named is refused in its words', async () => {
  const cwd = process.cwd();
  process.chdir(NOT_A_REPO);
  try {
    const out = await started({ brief: 'a note on tides', workflows: TEAM, repo: NOT_A_REPO });
    const id = out.id;
    assert.equal(runRecord(ROOT, id).place?.kind, 'folder');
    assert.deepEqual(
      [out.facts.workspace, out.facts.repository],
      [path.join(ROOT, 'runs', id, 'work'), false],
      'the start says where it works: a folder per step, with no git repository',
    );
    await assert.rejects(
      started({ brief: 'a note on tides', workflows: TEAM, repo: NOT_A_REPO, repoNamed: true }),
      (err: Error & { exitCode?: number }) =>
        err.exitCode === 2 && err.message.startsWith(`--repo ${NOT_A_REPO}: this workflow's steps say \`place: folder\``),
    );
  } finally {
    process.chdir(cwd);
  }
  assert.deepEqual(gitAsked(), []);
});

test('REFUSED: a card filed with a repository, whatever its team — repo: is retired, and a card names its workflow alone', async () => {
  const cwd = process.cwd();
  process.chdir(NOT_A_REPO);
  try {
    for (const workflow of ['note', 'change'])
      assert.throws(
        () => addToInbox({ text: 'a note on tides', workflow, repo: NOT_A_REPO }),
        (err: Error & { exitCode?: number; _tag?: string }) =>
          err._tag === 'Invalid' && err.exitCode === 2 && err.message.includes(NOT_A_REPO),
        workflow,
      );
    assert.deepEqual(cardNames(ROOT), [], 'refused before the card is written');
    const filed = addToInbox({ text: 'a note on tides', workflow: 'note' }).card;
    assert.deepEqual([filed.workflow, filed.repo], ['note', undefined], 'a folder team by its name, with no repository, is filed');
    dropRecord(ROOT, cardKey(filed.name));
  } finally {
    process.chdir(cwd);
  }
  assert.deepEqual(gitAsked(), []);
});

test('an old inbox card of a folder team: --repo at its start is refused, as on any card, and its retired repo: is not read, and said', async () => {
  const cwd = process.cwd();
  process.chdir(NOT_A_REPO);
  try {
    const file = path.join(ROOT, 'inbox', 'a-note-on-tides-old.md');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `---\nworkflow: note\nrepo: ${NOT_A_REPO}\n---\na note on tides\n`);
    await assert.rejects(
      started({ card: 'a-note-on-tides-old', at: NOT_A_REPO, repo: NOT_A_REPO, repoNamed: true }),
      (err: Error & { exitCode?: number }) => err.exitCode === 2 && err.message.includes('--repo'),
    );
    assert.ok(cardText(ROOT, 'a-note-on-tides-old') !== null, 'refused before anything is written: the card is still in the inbox');
    const out = await started({ card: 'a-note-on-tides-old', at: NOT_A_REPO });
    const run = runRecord(ROOT, out.id);
    assert.deepEqual(
      [run.place?.kind, run.from?.inbox, 'repo' in run],
      ['folder', 'a-note-on-tides-old', false],
      'the repository is ignored: the record has none',
    );
    assert.equal(out.ignoredRepo, NOT_A_REPO, 'the start says so, rather than leaving a person to look for the work in it');
    assert.ok(cardText(ROOT, 'a-note-on-tides-old') !== null, 'started, the card stays in the inbox');
  } finally {
    process.chdir(cwd);
  }
  assert.deepEqual(gitAsked(), []);
});

test("a queued old card of a folder team, started by a tick: its retired repo: is not read, and the tick's own line says so", async () => {
  const cwd = process.cwd();
  process.chdir(NOT_A_REPO);
  try {
    const card = (name: string, lines: string) => {
      const file = path.join(ROOT, 'inbox', `${name}.md`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `---\nworkflow: note\n${lines}---\na note on tides\n`);
      queueInInbox(name);
      return name;
    };
    const named = card('a-note-queued', `repo: ${NOT_A_REPO}\n`);
    const started = (await runPlaced(startQueued(NOT_A_REPO)))!;
    assert.ok('run' in started, JSON.stringify(started));
    const run = runRecord(ROOT, started.run);
    assert.deepEqual([run.place?.kind, run.from?.inbox, 'repo' in run], ['folder', named, false], 'the run looked at no repository');
    assert.equal(started.ignoredRepo, NOT_A_REPO, "the tick's start carries the card's repo, which the run read none of");
    assert.ok(
      queueLine(started).startsWith(`started ${named} as ${started.run} (`) && queueLine(started).includes(`repo: ${NOT_A_REPO}`),
      "and the line a daemon prints says it, in the sentence nemia start prints: a daemon's log is the only place a tick's start is read",
    );

    const plain = card('a-note-queued-plain', '');
    const next = (await runPlaced(startQueued(NOT_A_REPO)))!;
    assert.ok('run' in next, JSON.stringify(next));
    assert.equal(next.ignoredRepo, undefined, 'a card of the same folder team that names no repository has nothing to say');
    assert.equal(queueLine(next), `started ${plain} as ${next.run}`, 'so the line is not one every start carries');
  } finally {
    process.chdir(cwd);
  }
  assert.deepEqual(gitAsked(), []);
});

/**
 * The paths a brief names, of the kind a session would open: every backtick-quoted token that reads as a path rather than as a command or
 * a key, but those in a folder the step is filed with (`mounted`). A folder step is fenced to its own directory (`dontAsk`) and reads a
 * mounted folder alone outside it, so each of them has to be inside it and on disk.
 */
const pathsNamed = (brief: string, mounted: readonly string[] = []) =>
  [...brief.matchAll(/`([^`\n]+)`/g)]
    .map((m) => m[1])
    .filter((t) => /^given(\/|$)/.test(t) || t.startsWith('/'))
    .filter((t) => !mounted.some((m) => t === m || t.startsWith(`${m}/`)));

test("a folder team handed a card and no file copies the card into each root's given/inputs/cards, and its brief names it there", async () => {
  fs.mkdirSync(path.join(ROOT, 'inbox'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'inbox', 'tides-k2q9.md'), 'What the tides do.\n');
  const run = await runPlaced(startRun({ brief: 'a note handed a card', repo: NOT_A_REPO, workflowDir: FAN, cards: ['tides-k2q9'] }));
  const { e, tasks } = board();
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['a', 'b']);
  for (const name of ['a', 'b']) {
    const folder = path.join(ROOT, 'runs', run.id, 'work', name);
    assert.equal(fs.readFileSync(path.join(folder, 'given', 'inputs', 'cards', 'tides-k2q9.md'), 'utf8'), 'What the tides do.\n');
    const brief = tasks.get(`${run.id}-${name}`)?.spec.brief ?? '';
    assert.ok(brief.includes('`tides-k2q9`') && brief.includes('`given/inputs`'), `${name}'s brief names the card in its copy`);
  }
});

test('a folder team with a fan-in, given files at its start: what each brief tells a step to read is inside its own folder, and on disk', async () => {
  const run = await runPlaced(
    startRun({
      brief: 'two sides of a note',
      repo: NOT_A_REPO,
      workflowDir: FAN,
      inputs: [path.join(GIVEN_FILES, 'mock.png'), path.join(GIVEN_FILES, 'flat.png'), path.join(GIVEN_FILES, 'brief notes.md')],
    }),
  );
  const { e, tasks, settle } = board();
  const work = path.join(ROOT, 'runs', run.id, 'work');

  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['a', 'b']);
  for (const name of ['a', 'b']) {
    const folder = path.join(work, name);
    assert.deepEqual(
      fs.readdirSync(path.join(folder, 'given', 'inputs')).sort(),
      ['brief notes.md', 'flat.png', 'mock.png'],
      `${name} was given the run's inputs`,
    );
    assert.deepEqual(fs.readFileSync(path.join(folder, 'given', 'inputs', 'mock.png')), MOCK_PNG);
    const { brief, config } = tasks.get(`${run.id}-${name}`)!.spec as {
      brief: string;
      config?: { pictures?: { path: string; mediaType: string }[] };
    };
    assert.deepEqual(
      config?.pictures?.map((p) => [path.basename(p.path), p.mediaType]),
      [['mock.png', 'image/png']],
      'a step that waits on none is filed the one picture of the inputs, to be shown in its first message',
    );
    assert.deepEqual(runRecord(ROOT, run.id).steps[name]?.pictures, {
      shown: ['mock.png'],
      held: [{ name: 'flat.png', reason: 'format' }],
    });
    assert.match(brief, /`flat\.png` \(its format is none a model takes/, 'the brief names the picture held back, with its reason');
    assert.equal(fs.existsSync(path.join(folder, 'given', 'from')), false, "a root waits on nobody, so it is given nobody's folder");
  }
  fs.writeFileSync(path.join(work, 'a', 'side-a.md'), '# a\n');
  fs.writeFileSync(path.join(work, 'b', 'side-b.md'), '# b\n');
  fs.symlinkSync(path.join(ROOT, 'somewhere'), path.join(work, 'b', 'out'));

  for (const name of ['a', 'b']) settle(`${run.id}-${name}`, 'succeeded', WROTE_NONE);
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['c']);
  const c = path.join(work, 'c');
  assert.equal(tasks.get(`${run.id}-c`)!.spec.cwd, c, 'a fan-in gets a folder of its own');
  assert.equal(fs.readFileSync(path.join(c, 'given', 'from', 'a', 'side-a.md'), 'utf8'), '# a\n');
  assert.equal(fs.readFileSync(path.join(c, 'given', 'from', 'b', 'side-b.md'), 'utf8'), '# b\n');
  assert.deepEqual(
    fs.readdirSync(path.join(c, 'given', 'inputs')).sort(),
    ['brief notes.md', 'flat.png', 'mock.png'],
    "and the run's inputs, as its parents were",
  );
  assert.equal(
    (tasks.get(`${run.id}-c`)!.spec as { config?: { pictures?: unknown } }).config?.pictures,
    undefined,
    'a step that waits on others is shown no picture: the roots were',
  );
  assert.equal(runRecord(ROOT, run.id).steps.c?.pictures, undefined);
  assert.equal(
    fs.existsSync(path.join(c, 'given', 'from', 'b', 'out')),
    false,
    'a symlink is not copied: a link in the folder is the fence undone by a file',
  );
  assert.equal(
    fs.existsSync(path.join(c, 'given', 'from', 'b', 'given')),
    false,
    "nor a parent's own given/, which is its parents' work and not its own: what this step waits on is what that step made",
  );

  settle(`${run.id}-c`, 'succeeded', WROTE_NONE);
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['d']);
  assert.equal(tasks.get(`${run.id}-d`)!.spec.cwd, c, 'd continues c where it left off');
  assert.equal(
    fs.existsSync(path.join(c, 'given', 'from', 'a')),
    true,
    "and what c was given is still there, since nothing was made anew: d's brief says the run's files are in this folder",
  );

  for (const name of ['a', 'b', 'c', 'd']) {
    const { brief, cwd, config } = tasks.get(`${run.id}-${name}`)!.spec;
    const mounted = (config?.mounts ?? []).map((m) => m.path);
    for (const at of mounted) assert.ok(brief.includes(`\`${at}\``), `${name}'s brief names ${at}, which it is filed with:\n${brief}`);
    assert.ok(
      !mounted.reduce((rest, at) => rest.replaceAll(at, ''), brief).includes(ROOT),
      `${name}'s brief names no path under the store but the folders it is filed with, which its fence denies it:\n${brief}`,
    );
    const named = pathsNamed(brief, mounted);
    assert.ok(named.length, `${name}'s brief names a path`);
    for (const at of named) {
      assert.equal(path.isAbsolute(at), false, `${name}: ${at} is named by its path from the folder`);
      assert.ok(fs.existsSync(path.join(cwd, at)), `${name}: ${at} is on disk in its folder`);
    }
  }
  assert.deepEqual(
    tasks.get(`${run.id}-c`)!.spec.config?.mounts?.map((m) => path.basename(m.path)),
    ['c', 'a', 'b', String(runRecord(ROOT, run.id).workflowFiles)],
    "c is filed its own files folder, read-only, a's and b's artifacts folders and the run's copy of its workflow folder, so its brief is held to naming them",
  );
  assert.match(tasks.get(`${run.id}-c`)!.spec.brief, /- a: `given\/from\/a`\n- b: `given\/from\/b`/);
  assert.match(
    tasks.get(`${run.id}-a`)!.spec.brief,
    /`mock\.png`, a picture; `flat\.png`, a picture; `brief notes\.md`, a text file\. They are copied into `given\/inputs` in this folder\./,
  );
  const d = tasks.get(`${run.id}-d`)!.spec.brief;
  assert.match(
    d,
    /`mock\.png`, a picture; `flat\.png`, a picture; `brief notes\.md`, a text file\. They are copied into `given\/inputs` in this folder\./,
  );
  assert.doesNotMatch(d, /given\/from/, 'a step standing in the folder it was given is given nothing more');

  await runWith(e, forgetRun(run.id));
  assert.deepEqual(gitAsked(), []);
});

test('an old card with a repository queued onto a folder team is queued: its retired repo: is not read, and stays as written', async () => {
  const cwd = process.cwd();
  process.chdir(NOT_A_REPO);
  try {
    const file = path.join(ROOT, 'inbox', 'a-card-with-a-repo.md');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `---\nworkflow: change\nrepo: ${NOT_A_REPO}\n---\na change to make\n`);
    assert.equal(queueInInbox('a-card-with-a-repo', { workflow: 'note' }).was, 'queued');
    const queued = cardText(ROOT, 'a-card-with-a-repo') ?? '';
    assert.ok(queued.includes('workflow: note') && queued.includes(`repo: ${NOT_A_REPO}`), queued);
    assert.equal(queueInInbox('a-card-with-a-repo', { off: true }).was, 'taken back');
    dropRecord(ROOT, cardKey('a-card-with-a-repo'));
  } finally {
    process.chdir(cwd);
  }
  assert.deepEqual(gitAsked(), []);
});

test("a fan-in filed a second time is given its parent's folder as it stands then, not laid over the copy it had", async () => {
  const run = await runPlaced(startRun({ brief: 'two sides, then a second look', repo: NOT_A_REPO, workflowDir: FAN }));
  const { e, tasks, settle } = board();
  const work = path.join(ROOT, 'runs', run.id, 'work');
  const givenA = path.join(work, 'c', 'given', 'from', 'a');

  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  fs.writeFileSync(path.join(work, 'a', 'keep.md'), '# kept\n');
  fs.writeFileSync(path.join(work, 'a', 'gone.md'), '# only the first time\n');
  for (const name of ['a', 'b']) settle(`${run.id}-${name}`, 'succeeded', WROTE_NONE);
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['c']);
  assert.deepEqual(fs.readdirSync(givenA).sort(), ['gone.md', 'keep.md'], 'what a had made when c was first filed');
  settle(`${run.id}-c`, 'succeeded', WROTE_NONE);

  const record = runRecord(ROOT, run.id);
  record.steps.c = unfiled(record.steps.c);
  plantRecord(ROOT, runKey(run.id), JSON.stringify(record, null, 2));
  fs.rmSync(path.join(work, 'a', 'gone.md'));
  fs.writeFileSync(path.join(work, 'a', 'said.md'), '# what it says now\n');

  const again = await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  assert.deepEqual(again.filed, ['c'], again.notes.join('\n'));
  assert.equal(tasks.get(`${run.id}-c-try2`)!.spec.cwd, path.join(work, 'c'), 'the folder it had, since a send-back keeps it');
  assert.deepEqual(
    fs.readdirSync(givenA).sort(),
    ['keep.md', 'said.md'],
    "a's folder as it stands now — the copy is replaced, not merged over, or the step reads work that is not there any more",
  );

  await runWith(e, forgetRun(run.id));
  assert.deepEqual(gitAsked(), []);
});

test("a parent's regular file called `given` is its work, and reaches the step after it: only the run's own given/ directory stays behind", async () => {
  const run = await runPlaced(startRun({ brief: 'two sides, one of them fond of a name', repo: NOT_A_REPO, workflowDir: FAN }));
  const { e, settle } = board();
  const work = path.join(ROOT, 'runs', run.id, 'work');
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  fs.writeFileSync(path.join(work, 'b', 'given'), 'what b was given to understand\n');
  for (const name of ['a', 'b']) settle(`${run.id}-${name}`, 'succeeded', WROTE_NONE);
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['c']);
  assert.equal(
    fs.readFileSync(path.join(work, 'c', 'given', 'from', 'b', 'given'), 'utf8'),
    'what b was given to understand\n',
    "b has no parent and the run no inputs, so the run made no given/ in b's folder: b's file of that name is its work, copied on",
  );
  await runWith(e, forgetRun(run.id));
});

test("REFUSED: a step's given/ that is a link is never followed — filed again, nothing outside the folder is removed or written, and the pass says why", async () => {
  const run = await runPlaced(startRun({ brief: 'two sides, then a second look', repo: NOT_A_REPO, workflowDir: FAN }));
  const { e, settle } = board();
  const work = path.join(ROOT, 'runs', run.id, 'work');
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  fs.writeFileSync(path.join(work, 'a', 'side-a.md'), '# a\n');
  for (const name of ['a', 'b']) settle(`${run.id}-${name}`, 'succeeded', WROTE_NONE);
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['c']);
  settle(`${run.id}-c`, 'succeeded', WROTE_NONE);

  const outside = path.join(ROOT, 'outside-the-run');
  fs.mkdirSync(path.join(outside, 'from', 'a'), { recursive: true });
  fs.writeFileSync(path.join(outside, 'from', 'a', 'theirs.md'), "not the run's to touch\n");
  fs.rmSync(path.join(work, 'c', 'given'), { recursive: true });
  fs.symlinkSync(outside, path.join(work, 'c', 'given'));

  const record = runRecord(ROOT, run.id);
  record.steps.c = unfiled(record.steps.c);
  plantRecord(ROOT, runKey(run.id), JSON.stringify(record, null, 2));
  let said = '';
  let filed: string[] = [];
  try {
    const pass = await runWith(e, advanceRun(runRecord(ROOT, run.id)));
    filed = pass.filed;
    said = pass.notes.join('\n');
  } catch (err) {
    said = (err as Error).message;
  }
  assert.deepEqual(filed, [], 'c is not filed through a link');
  assert.match(said, /given is a link, and `given\/` in a step's folder is the run's own/);
  assert.match(said, /Remove or rename it/);
  assert.equal(
    fs.readFileSync(path.join(outside, 'from', 'a', 'theirs.md'), 'utf8'),
    "not the run's to touch\n",
    'what the link points at is as it was',
  );
  assert.deepEqual(
    fs.readdirSync(path.join(outside, 'from', 'a')),
    ['theirs.md'],
    'and nothing of the run was written in a directory shaped as the copy is, which a followed link would empty',
  );
  await runWith(e, forgetRun(run.id));
});

test('the whole decision of a folder run: where the work is, and the one command there is', async () => {
  const run = await runPlaced(startRun({ brief: 'a note on tides', repo: NOT_A_REPO, workflowDir: TEAM }));
  const { e, settle } = board();
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  fs.writeFileSync(path.join(ROOT, 'runs', run.id, 'work', 'write', 'note.md'), '# Tides\n');
  settle(`${run.id}-write`, 'succeeded', SIGNED);
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  settle(`${run.id}-review`, 'succeeded', { ...SIGNED, artifacts: [] });
  await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  const read = await decisionAt(e, run.id);
  const decided = read.decided!;
  const d = read.decision;
  assert.ok('commands' in d && decided.decision.kind === 'awaiting', JSON.stringify(d));
  assert.deepEqual(decided.decision.unverified, ['review', 'write'], 'no check: declared; only its own word says it worked');
  assert.deepEqual([d.touched, d.sensitive, d.standings, read.results], [[], [], [], []], 'no branch to read');
  for (const name of ['write', 'review']) {
    const c = decided.closeouts[name];
    assert.equal(c && !('error' in c) ? c.summary : c, 'wrote it');
    assert.equal(d.used[name]?.used, 'not measured');
    assert.deepEqual(
      decided.timeline.steps[name]?.map((x) => [x.try, x.session?.at, x.session?.filedAt]),
      [[1, 'unspawned', null]],
      'settled before it spawned, its filing not known',
    );
  }
  assert.deepEqual(
    artifactFiles(ROOT, read.run, 'write').map((f) => [path.relative(ROOT, f.path), f.bytes]),
    [[path.join('runs', run.id, 'artifacts', 'write', 'note.md'), 8]],
  );
  assert.deepEqual(artifactFiles(ROOT, read.run, 'review'), []);
  assert.equal(d.cost, 'run not measured');
  const { queued, ran, wall } = decided.timeline.run;
  assert.deepEqual([queued, ran, wall], ['—', '—', 'not known']);
  assert.deepEqual([isRepositoryRun(read.run), read.run.workspace], [false, path.join(ROOT, 'runs', run.id, 'work')]);
  assert.deepEqual(d.commands, forgetOffered(run.id));
  assert.deepEqual(gitAsked(), []);
});
