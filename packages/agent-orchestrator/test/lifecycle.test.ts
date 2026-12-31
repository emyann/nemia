/**
 * A run's life on disk, told as a person's stories: a chain that runs to success, a diamond that fans out and in, and a step that fails
 * before a run is cancelled. Each story is one test on the stage (`story.ts`): `nemia start` writes the record, the tick files and hands
 * off each step on the engine's stand-in and the test place, and the verbs read what is there. What `assess`, `cancelPlan`, a brief,
 * `workspacePlan`, `cutName` and `handOffDue` decide is pure, in `assess-lifecycle.test.ts`; the order of a record's steps and a run's id
 * in `src/record/record.test.ts`. The races of a cancel with a tick and the crash windows of a pass stay focused in `store.test.ts`.
 *
 * The test's store is its own, at `ROOT`, given as `ENV`, with `WF_DEFAULT_FACTORY_STARTS` in it: its runs start
 * in repositories no factory holds.
 */
import { keepSteps, plantRun, runRecord, runText, stepsOfRecord, stepsRecorded, writeRun } from '../testing.ts';
import { afterEach, beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { Run } from '../src/run.ts';
import type { PlaceOutcome } from '../src/place/place.ts';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { decidedOn } from './screens.ts';
import { namesFor } from './assessed.ts';
import { placeOver, unreadBy } from './place-over.ts';
import { advanceRun, cancelRun, decideRun, list, startRun, runWith } from '../src/runner.ts';
import { stepsNow } from './steps-now.ts';
import { LINE_NAME } from '../src/run.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { told, type StartedAnswer } from './typed.ts';
import type { RunsListed } from '../src/list/list.ts';
import { typed } from './typed.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-lifecycle-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: undefined,
  WF_DEFAULT_FACTORY_STARTS: '1',
};
/** A run's steps read now, at this test's store. */
const stepsOf = (run: Parameters<typeof stepsNow>[0]) => stepsNow(run, ROOT);
const stage = staged({ runWith, main: told, engineOf, env: ENV });

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const world = () => stage.place().world;
/** One pass of the tick over the run `id`, on the stage's engine. */
const tick = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
/** The brief the engine was filed with for the task `id`. */
const briefOf = (id: string) => stage.board().tasks.get(id)!.spec.brief;
/** A repository with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  world().repository(repo, {});
  return repo;
};
/** A workflow folder of `steps`, each its file's frontmatter lines past `place: git`, and its body `<name> it`. */
const folderOf = (steps: Record<string, string[]>) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  for (const [name, lines] of Object.entries(steps)) {
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, `${name}.md`), `---\nkind: step\n${['place: git', ...lines].join('\n')}\n---\n${name} it\n`);
  }
  return dir;
};
/** The paths `checkout` holds uncommitted, a line each. */
const uncommitted = (checkout: string) => world().changes(checkout).join('\n');
/** The first line of the message of each commit the checkout's head follows, itself first, a merge's first parent first. */
const subjects = (checkout: string) => {
  const seen: string[] = [];
  const next = [world().head(checkout)];
  while (next.length) {
    const at = next.shift()!;
    if (seen.includes(at)) continue;
    seen.push(at);
    next.push(...world().read(checkout, at).parents);
  }
  return seen.map((id) => world().read(checkout, id).message.split('\n')[0]) satisfies string[];
};
/** The step names `nemia get runs <id>` reads of the run, in its order. */
const lsNames = async (id: string) => {
  const { runs } = (await typed(['ls', id], stage.board().e, undefined, stage.place().place, ENV)) as RunsListed;
  assert.deepEqual(
    runs.map(({ run }) => run.id),
    [id],
    '`nemia get runs <id>` reads that one run',
  );
  return (runs[0]?.listed.steps ?? []).map((step) => step.name);
};
/** The steps the decision of `<id>` reads, in its order: the order the client's `nemia decide` prints them in. */
const decideNames = async (id: string, steps: readonly string[]) =>
  (await decidedOn(stage, id)).steps.map((x) => x.name).filter((n) => steps.includes(n));
/** The test place, its `verb` answering `outcome`, each call counted, as the layer a pass is given it by. */
const placeAnswering = <V extends 'make' | 'handoff'>(verb: V, outcome: PlaceOutcome<V>) => {
  let asked = 0;
  const answer = () => {
    asked += 1;
    return outcome;
  };
  return { layer: PlaceService.layer(placeOver(stage.place().place, { [verb]: answer })), asked: () => asked };
};

/** The date moved by hand past the longest wait between two attempts of a run's setup: no wait. */
const pastTheWait = () => {
  const now = Date.now();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now + 5 * 60_000 + 1000);
};
afterEach(() => void vi.useRealTimers());

describe('a chain runs to success: plan → implement → review, on one line of work', () => {
  const s = story(test);
  let id = '';
  let line = '';
  const ORDER = ['plan', 'implement', 'review'];
  s.test('`nemia start` says the steps in the order they run, and keys the record so, whose files sort another way', async () => {
    const dir = folderOf({ implement: ['after: plan'], plan: [], review: ['after: implement', 'check: npm test'] });
    const started = (await stage.main(['start', 'plan the flag', '--workflows', dir, '--repo', aRepo()])) as StartedAnswer;
    id = started.id;
    assert.deepEqual(started.facts.steps, [{ name: 'plan' }, { name: 'implement' }, { name: 'review' }], 'in the order they run');
    const run = runRecord(ROOT, id);
    assert.deepEqual([Object.keys(run.steps), stepsOfRecord(ROOT, id).map((x) => x.name)], [ORDER, ORDER]);
  });
  s.test("the first pass files only the root, cut under the run's own name, told its prose and the request", async () => {
    const pass = await tick(id);
    assert.deepEqual([pass.filed, pass.status], [['plan'], 'running']);
    const plan = runRecord(ROOT, id).steps.plan;
    line = path.join(ROOT, 'worktrees', id, LINE_NAME);
    assert.equal(plan.workspace, line, 'one worktree per card, named for the run');
    assert.equal(plan.branch, `wf/${id}/${LINE_NAME}`, 'and one branch, which is what a pull request on GitHub reads');
    const brief = briefOf(`${id}-plan`);
    assert.match(brief, /plan it/);
    assert.match(brief, /plan the flag/, 'the request travels to every step');
    assert.doesNotMatch(brief, /Where to look/, 'nothing is said of a workspace nobody has touched');
  });
  s.test('while the root works, a pass files nothing, however many times it looks', async () => {
    stage.board().settle(`${id}-plan`, 'working');
    for (const _ of [1, 2]) assert.deepEqual([(await tick(id)).filed, (await tick(id)).status], [[], 'running']);
    assert.deepEqual(stage.board().filings, [`${id}-plan`]);
  });
  s.test('the root signs off: its work is handed off, and the next step filed on its line, pointed at the work', async () => {
    fs.writeFileSync(path.join(line, 'plan.txt'), 'the plan\n');
    stage.board().settle(`${id}-plan`, 'succeeded', SIGNED);
    assert.deepEqual((await tick(id)).filed, ['implement'], 'filed once the step before it SUCCEEDED');
    assert.match(subjects(line)[0], /^plan: hand off/);
    assert.equal(uncommitted(line), '');
    const implement = runRecord(ROOT, id).steps.implement;
    assert.deepEqual([implement.workspace, implement.branch], [line, `wf/${id}/${LINE_NAME}`], 'the line, inherited');
    const brief = briefOf(`${id}-implement`);
    assert.match(brief, /Where to look/);
    assert.match(brief, /plan/, 'told who was here before it');
    assert.match(brief, /not an account of it/, 'and that it judges the change, not a claim');
  });
  s.test("implement signs off: handed off, review filed in the same checkout, and review's work in progress is review's", async () => {
    fs.writeFileSync(path.join(line, 'feature.txt'), 'work\n');
    stage.board().settle(`${id}-implement`, 'succeeded', SIGNED);
    assert.deepEqual((await tick(id)).filed, ['review']);
    assert.match(subjects(line)[0], /^implement: hand off/);
    fs.writeFileSync(path.join(line, 'half-reviewed.txt'), 'wip\n');
    await tick(id);
    assert.match(uncommitted(line), /half-reviewed\.txt/, "not committed under implement's name");
  });
  s.test("review signs off: handed off, then its check filed — the suite's litter stays off the branch, by either step", async () => {
    stage.board().settle(`${id}-review`, 'succeeded', SIGNED);
    assert.deepEqual((await tick(id)).checked, ['review']);
    assert.match(subjects(line)[0], /^review: hand off/, 'the pass hands review off, then files its check on that tree');
    assert.match(world().changed(line, world().head(line)).join('\n'), /half-reviewed\.txt/);
    fs.writeFileSync(path.join(line, 'coverage.out'), 'litter\n');
    stage.board().settle(`${id}-review-check`, 'working');
    await tick(id);
    await tick(id);
    assert.match(uncommitted(line), /coverage\.out/, 'left untracked');
  });
  s.test('`nemia get runs` names the steps in the order they run', async () => {
    assert.deepEqual(await lsNames(id), ORDER);
  });
  s.test('the check passes: the run succeeded, each step handed off once, and `nemia decide` reads in order', async () => {
    stage.board().settle(`${id}-review-check`, 'succeeded', undefined, 0);
    const last = await tick(id);
    assert.equal(last.status, 'succeeded');
    const handed = subjects(line)
      .filter((x) => / hand off/.test(x))
      .map((x) => x.split(':')[0]);
    assert.deepEqual(handed, ['review', 'implement', 'plan'], 'one hand-off per finished step');
    const { decision: d } = await stage.runWith(stage.board().e, decideRun(id));
    assert.deepEqual(d.kind === 'awaiting' && [d.outcome, d.failed], ['succeeded', []]);
    assert.deepEqual(await decideNames(id, ORDER), ORDER);
  });
  s.test(
    "a record keyed in the folder's order, its frozen steps read in the steps' order, reads, lists and decides in that order",
    async () => {
      const folderOrder = ['implement', 'plan', 'review'];
      const run = runRecord(ROOT, id);
      const legacyId = `${id}-legacy`;
      const { stepsFiles: _stepsFiles, steps, ...rest } = run;
      const kept = stepsOfRecord(ROOT, id);
      plantRun(
        ROOT,
        legacyId,
        JSON.stringify({
          ...rest,
          id: legacyId,
          stepsFiles: keepSteps(
            ROOT,
            folderOrder.map((name) => kept.find((x) => x.name === name)),
          ),
          steps: Object.fromEntries(folderOrder.map((name) => [name, steps[name]])),
        }),
      );
      const legacy = runRecord(ROOT, legacyId);
      assert.deepEqual([Object.keys(legacy.steps), stepsRecorded(ROOT, legacy).map((x) => x.name)], [folderOrder, ORDER]);
      assert.deepEqual(
        stepsOf(legacy).map((x) => x.name),
        ORDER,
        legacyId,
      );
      assert.deepEqual(
        (await stage.runWith(stage.board().e, list(stage.board().e, legacy))).steps.map((x) => x.name),
        ORDER,
        legacyId,
      );
      assert.deepEqual(await lsNames(legacyId), ORDER, legacyId);
      assert.deepEqual(await decideNames(legacyId, ORDER), ORDER, legacyId);
    },
  );
});

describe('a diamond fans out and in: two roots side by side, and a step after both that holds their merged work', () => {
  const s = story(test);
  let id = '';
  s.test('the two roots are filed together, each in a directory of its own', async () => {
    const dir = folderOf({ a: [], b: [], join: ['after: a, b'] });
    id = (await stage.runPlaced(startRun({ brief: 'split the work', repo: aRepo(), workflowDir: dir }))).id;
    assert.deepEqual([...(await tick(id)).filed].sort(), ['a', 'b'], 'a DAG, not a queue');
    const { a, b } = runRecord(ROOT, id).steps;
    assert.deepEqual(
      [a.workspace, a.branch, b.workspace, b.branch],
      [path.join(ROOT, 'worktrees', id, LINE_NAME), `wf/${id}/${LINE_NAME}`, path.join(ROOT, 'worktrees', id, 'b'), `wf/${id}/b`],
      "the first root is the run's line; the second another line, under its own step name: two sessions never share a directory",
    );
  });
  s.test('the fan-in waits while one root still works', async () => {
    const { a, b } = runRecord(ROOT, id).steps;
    fs.writeFileSync(path.join(a.workspace!, 'shared.txt'), 'from a\n');
    fs.writeFileSync(path.join(b.workspace!, 'shared.txt'), 'from b\n');
    fs.writeFileSync(path.join(b.workspace!, 'only-b.txt'), 'b alone\n');
    stage.board().settle(`${id}-a`, 'succeeded', SIGNED);
    stage.board().settle(`${id}-b`, 'working');
    assert.deepEqual((await tick(id)).filed, [], 'join waits for BOTH');
  });
  s.test(
    "both done: the fan-in is cut on its own, merging both, and told the merged work and the conflicts in the place's words",
    async () => {
      stage.board().settle(`${id}-b`, 'succeeded', SIGNED);
      assert.deepEqual((await tick(id)).filed, ['join']);
      const join = runRecord(ROOT, id).steps.join;
      assert.deepEqual([join.workspace, join.branch], [path.join(ROOT, 'worktrees', id, 'join'), `wf/${id}/join`]);
      assert.match(subjects(join.workspace!)[0], /^a: hand off/, 'cut from a, the first of its `after` in order');
      assert.equal(world().staged(join.workspace!), world().tip(join.workspace!, `wf/${id}/b`), "b's work merged into it, left staged");
      assert.equal(fs.readFileSync(path.join(join.workspace!, 'only-b.txt'), 'utf8'), 'b alone\n');
      const brief = briefOf(`${id}-join`);
      assert.match(brief, /work of a and b has been merged/);
      assert.match(brief, /- shared\.txt\n/);
      assert.ok(brief.includes(stage.place().place.declared.say.conflicts), "the place's words for seeing them");
    },
  );
  s.test('REFUSED at shipped defaults: a make that answers a workspace other than the one asked is read as not heard', async () => {
    const elsewhere = scratch('wf-lifecycle-elsewhere-');
    const run = await stage.runPlaced(startRun({ brief: 'split the work', repo: aRepo(), workflowDir: folderOf({ a: [] }) }));
    const place = placeAnswering('make', { answer: { workspace: elsewhere, branch: 'b', conflicts: [], notes: [] } });
    const at = path.join(ROOT, 'worktrees', run.id, LINE_NAME);
    for (const pass of [1, 2]) {
      const ticked = await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, run.id)).pipe(Effect.provide(place.layer)));
      if (pass === 1) namesFor(`pass ${pass}`, ticked.notes[0], 'a: not cut', elsewhere, at);
      assert.deepEqual(ticked.filed, [], `pass ${pass}: nothing filed`);
      assert.ok(!('workspace' in runRecord(ROOT, run.id).steps.a), `pass ${pass}: the record holds no workspace, not even undefined`);
      assert.equal(place.asked(), 1, `pass ${pass}: a second ask waits its turn (\`test/setup.test.ts\`)`);
    }
    pastTheWait();
    assert.deepEqual((await tick(run.id)).filed, ['a'], 'a place that answers where it was asked files the step');
    assert.equal(runRecord(ROOT, run.id).steps.a.workspace, at);
  });
  s.test(
    'REFUSED by the place: a make it refuses, or that is not heard, files nothing and leaves no workspace or branch on the record',
    async () => {
      const run = await stage.runPlaced(startRun({ brief: 'split the work', repo: aRepo(), workflowDir: folderOf({ a: [] }) }));
      const outcomes: Array<[PlaceOutcome<'make'>, string[]]> = [
        [{ refused: 'no room' }, ['the place refused', 'no room']],
        [unreadBy('make', 'fatal: broke'), ["the place's make was not heard", 'fatal: broke', 'asked again by itself']],
      ];
      for (const [outcome, said] of outcomes) {
        pastTheWait();
        const ticked = await stage.runWith(
          stage.board().e,
          advanceRun(runRecord(ROOT, run.id)).pipe(Effect.provide(placeAnswering('make', outcome).layer)),
        );
        assert.deepEqual([ticked.notes.length, ticked.filed], [1, []]);
        namesFor(said[0], ticked.notes[0], 'a: not cut', ...said);
        const a = runRecord(ROOT, run.id).steps.a;
        assert.ok(!('workspace' in a) && !('branch' in a), JSON.stringify(a));
      }
      assert.ok(!stage.board().filings.includes(`${run.id}-a`), 'nothing filed');
    },
  );
  s.test(
    'REFUSED: a make that does not say it made the copy of the inputs it was asked is read as not heard; one that makes it files the step, told of the copy',
    async () => {
      const input = path.join(scratch('wf-lifecycle-input-'), 'DESIGN.md');
      fs.writeFileSync(input, 'a draft\n');
      const run = await stage.runPlaced(
        startRun({ brief: 'put the draft in place', repo: aRepo(), workflowDir: folderOf({ a: [] }), inputs: [input] }),
      );
      const real = stage.place().place;
      let asked: unknown;
      const forgetting = placeOver(real, {
        make: (request) => {
          asked = request.given;
          const outcome = real.askNow('make', request);
          if (!('answer' in outcome)) return outcome;
          const { given: _given, ...answer } = outcome.answer;
          return { answer };
        },
      });
      const ticked = await stage.runWith(
        stage.board().e,
        advanceRun(runRecord(ROOT, run.id)).pipe(Effect.provide(PlaceService.layer(forgetting))),
      );
      assert.deepEqual(asked, { from: path.join(ROOT, 'runs', run.id, 'inputs'), to: 'given/inputs' });
      assert.deepEqual(ticked.filed, []);
      namesFor('without the copy', ticked.notes.at(-1) ?? '', 'a: not cut', 'given/inputs', 'asked again by itself');
      pastTheWait();
      assert.deepEqual((await tick(run.id)).filed, ['a'], 'a place that makes the copy files the step');
      const at = runRecord(ROOT, run.id).steps.a.workspace!;
      assert.equal(fs.readFileSync(path.join(at, 'given', 'inputs', 'DESIGN.md'), 'utf8'), 'a draft\n');
      assert.deepEqual(world().changes(at), [], 'the copy is no change of the workspace');
      assert.ok(briefOf(`${run.id}-a`).includes('`given/inputs`'), 'the brief names the copy');
    },
  );
});

describe("a run on a clone works from its remote's base: the checkout is brought up to it before each step, and left when it cannot be", () => {
  let origin!: string;
  let clone!: string;
  let cloned!: PlaceOutcome<'clone'>;
  beforeAll(() => {
    const t = teardowns();
    origin = aRepo();
    clone = path.join(ROOT, `clone-${path.basename(origin)}`);
    cloned = stage.place().place.askNow('clone', { url: `file://${origin}`, into: clone });
    assert.ok('answer' in cloned, JSON.stringify(cloned));
    return t.end;
  });
  const s = story(test);
  let id = '';
  s.test('someone else lands on the remote before the first step: its pass fast-forwards the checkout, and says so', async () => {
    const run = await stage.runPlaced(startRun({ brief: 'follow', repo: clone, workflowDir: folderOf({ a: [], b: ['after: a'] }) }));
    id = run.id;
    const from = world().head(clone);
    const landed = world().branch(origin, 'main', { 'theirs.txt': 'landed elsewhere\n' });
    const pass = await tick(id);
    assert.deepEqual(pass.filed, ['a']);
    assert.equal(world().head(clone), landed, 'the checkout is where its remote is');
    assert.equal(fs.readFileSync(path.join(clone, 'theirs.txt'), 'utf8'), 'landed elsewhere\n');
    namesFor(
      'fast-forwarded',
      pass.notes.find((n) => n.startsWith('a: base:')),
      clone,
      from.slice(0, 12),
      landed.slice(0, 12),
      'origin/main',
    );
  });
  s.test(
    'a checkout with a change not committed is left as it is when the remote moves again, and the step is cut all the same',
    async () => {
      const at = world().head(clone);
      world().branch(origin, 'main', { 'theirs.txt': 'landed again\n' });
      fs.writeFileSync(path.join(clone, 'mine.txt'), "a person's\n");
      stage.board().settle(`${id}-a`, 'succeeded', SIGNED);
      const pass = await tick(id);
      assert.deepEqual(pass.filed, ['b']);
      assert.equal(world().head(clone), at, 'nothing moved');
      assert.equal(fs.readFileSync(path.join(clone, 'mine.txt'), 'utf8'), "a person's\n", 'the change is kept');
      namesFor(
        'left',
        pass.notes.find((n) => n.startsWith('b: base:')),
        clone,
        'origin/main',
      );
    },
  );
});

describe('a step that signed off, whose work its place refuses to hand off', () => {
  const s = story(test);
  const WHY = "the session ended on another run's branch";
  let id = '';
  s.test('nothing after it starts, its check included, and the run says why until the work is handed off', async () => {
    const dir = folderOf({ implement: ['check: npm test'], review: ['after: implement'] });
    id = (await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: dir }))).id;
    await tick(id);
    fs.writeFileSync(path.join(ROOT, 'worktrees', id, LINE_NAME, 'left.txt'), 'work\n');
    stage.board().settle(`${id}-implement`, 'succeeded', SIGNED);
    const place = placeAnswering('handoff', { refused: WHY });
    for (const pass of [1, 2]) {
      const ticked = await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)).pipe(Effect.provide(place.layer)));
      assert.deepEqual([ticked.checked, ticked.filed, place.asked()], [[], [], pass], `pass ${pass}`);
      assert.deepEqual(runRecord(ROOT, id).steps.implement.handOffRefused, { taskId: `${id}-implement`, message: WHY });
      const { runs } = (await typed(['ls', id], stage.board().e, undefined, stage.place().place, ENV)) as RunsListed;
      const listed = runs[0]?.listed;
      assert.ok(listed && 'waitingOnYou' in listed, 'the run is judged');
      namesFor('its row', listed.steps.find((step) => step.name === 'implement')?.note ?? '', WHY);
      assert.ok(listed.waitingOnYou.includes('implement'), 'the run waits on a person');
    }
  });
  s.test('once the place takes it, the work is committed, the refusal is gone and the check is filed on that pass', async () => {
    assert.deepEqual((await tick(id)).checked, ['implement']);
    const { handOffRefused, handedOff } = runRecord(ROOT, id).steps.implement;
    assert.deepEqual([handOffRefused, handedOff], [undefined, `${id}-implement`]);
    assert.equal(uncommitted(path.join(ROOT, 'worktrees', id, LINE_NAME)), '');
  });
});

describe('a failed step, then a cancelled run', () => {
  const s = story(test);
  let failed = '';
  let workspace = '';
  s.test('implement fails, leaving work in its worktree', async () => {
    const dir = folderOf({ implement: [], review: ['after: implement'] });
    const run = await stage.runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: dir }));
    failed = run.id;
    await tick(failed);
    workspace = runRecord(ROOT, failed).steps.implement.workspace!;
    fs.writeFileSync(path.join(workspace, 'half-done.txt'), 'work\n');
    stage.board().settle(`${failed}-implement`, 'failed');
  });
  s.test('REFUSED by the place: a hand-off it refuses is not marked done — the notes say why, and the next pass asks again', async () => {
    const place = placeAnswering('handoff', { refused: 'a hook said no' });
    for (const pass of [1, 2]) {
      const ticked = await stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, failed)).pipe(Effect.provide(place.layer)));
      assert.equal(ticked.notes.length, 1);
      namesFor(`pass ${pass}`, ticked.notes[0], 'implement: not handed off', 'a hook said no', 'asked again on the next pass');
      assert.equal(runRecord(ROOT, failed).steps.implement.handedOff, undefined, `pass ${pass}: not marked`);
      assert.equal(place.asked(), pass, `pass ${pass}: the place was asked`);
    }
    assert.match(uncommitted(workspace), /half-done\.txt/, 'the work is where the step left it');
  });
  s.test('the failed step is handed off, and blocks what waits on it: the run failed, and `nemia decide` names it', async () => {
    const pass = await tick(failed);
    assert.deepEqual([pass.filed, pass.status], [[], 'failed']);
    assert.equal(runRecord(ROOT, failed).steps.implement.handedOff, `${failed}-implement`);
    assert.equal(uncommitted(workspace), '');
    assert.match(subjects(workspace)[0], /^implement: hand off/);
    const { decision: d } = await stage.runWith(stage.board().e, decideRun(failed));
    assert.deepEqual(d.kind === 'awaiting' && [d.outcome, d.failed], ['failed', ['implement']]);
  });
  s.test('cancelling the failed run is no error, and does not relabel it', async () => {
    const { plan } = await stage.runWith(stage.board().e, cancelRun(failed));
    assert.deepEqual(plan, { kind: 'finished', status: 'failed' });
    assert.equal(runRecord(ROOT, failed).cancelledAt, undefined, 'nothing is written');
  });
  let id = '';
  let check = '';
  s.test('a second run: one root signs off and its check runs, the other still queued', async () => {
    const dir = folderOf({ a: ['check: npm test'], b: [], join: ['after: a, b'] });
    id = (await stage.runPlaced(startRun({ brief: 'call it off', repo: aRepo(), workflowDir: dir }))).id;
    await tick(id);
    stage.board().settle(`${id}-a`, 'succeeded', SIGNED);
    assert.deepEqual((await tick(id)).checked, ['a']);
    check = `${id}-a-check`;
    stage.board().settle(check, 'working');
  });
  s.test("`nemia cancel` stops both — the running check and the queued step — and the mark outlives the pass's write", async () => {
    const before = runText(ROOT, id) ?? '';
    const { plan } = await stage.runWith(stage.board().e, cancelRun(id));
    assert.deepEqual(plan, {
      kind: 'cancel',
      stop: [
        { name: 'a (check)', taskId: check },
        { name: 'b', taskId: `${id}-b` },
      ],
    });
    assert.deepEqual(stage.board().stopped, [check, `${id}-b`]);
    plantRun(ROOT, id, before);
    assert.ok(runRecord(ROOT, id).cancelledAt, 'the daemon wrote back the copy it read before the cancel, and the mark is in its own file');
  });
  s.test('the next pass files nothing, and asks the engine to stop nothing it was asked to stop already', async () => {
    const pass = await tick(id);
    assert.deepEqual([pass.filed, pass.checked, pass.status], [[], [], 'cancelled']);
    assert.deepEqual(stage.board().stopped, [check, `${id}-b`], "the engine's record says the stop request is already on each task");
  });
  s.test('cancelling again keeps the first time, and asks the engine nothing again', async () => {
    const first = runRecord(ROOT, id).cancelledAt;
    const { plan } = await stage.runWith(stage.board().e, cancelRun(id));
    assert.deepEqual(plan, {
      kind: 'already-cancelled',
      at: first,
      stop: [
        { name: 'a (check)', taskId: check },
        { name: 'b', taskId: `${id}-b` },
      ],
    });
    assert.equal(runRecord(ROOT, id).cancelledAt, first);
    assert.deepEqual(stage.board().stopped, [check, `${id}-b`], 'the engine would refuse the second ask');
  });
  s.test('a step whose task the engine no longer has is unknown, not queued: cancelling stops nobody', async () => {
    const amnesia: Run = {
      ...runRecord(ROOT, failed),
      id: `${failed}-amnesia`,
      steps: { implement: { taskId: `${failed}-amnesia-implement` }, review: { taskId: null } },
    };
    writeRun(ROOT, amnesia);
    const { plan } = await stage.runWith(stage.board().e, cancelRun(amnesia.id));
    assert.ok(plan.kind === 'finished' || plan.stop.length === 0, 'nothing reported as stopped');
    assert.deepEqual(stage.board().stopped, [check, `${id}-b`]);
  });
});
