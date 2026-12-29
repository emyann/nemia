/**
 * `nemia hold`: a person's word that a run files nothing more until other runs land, told on the stage (`story.ts`) — the test place and
 * the engine's stand-in. The story: a run held until another succeeds, said by every screen with the person's why and who, nothing filed
 * nor asked of anyone while it stands, and lifted by the tick once the run it names lands — which is where it meets `--after`
 * (`waiting.test.ts`). Beside it, one table of what `nemia hold` refuses, how a hold's file written by hand reads, and the claims kept
 * focused: a circle, a hold read in the middle of a pass, a hold put again in a race, the typed failures and the defects. `--until=<run>`
 * is the same flag as `--until <run>`: nothing is refused of it but the run it names.
 *
 * Its words, pure, are in `src/wait/wait.test.ts`; a hold refused where git alone can say why — another base branch, a result branch
 * removed by hand — is in `hold-git.boundary.test.ts`, on real git. Two whole decisions of a loop out of rounds live here too. The test's
 * store is its own, at `ROOT`, given as `ENV`.

 */
import { askNames, askText, dropMarker, listRuns, markerText, plantAsk, plantMarker, runIds, runRecord } from '../testing.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { takeBackAsk } from '../src/take-back/take-back.verb.ts';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import type { Finishes } from 'test-kit/checkpoints';
import { teardowns, outlived } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Engine, EngineService } from '../src/runtime-client.ts';
import type { Refusal } from '../src/refusal/refusal.ts';
import type { Holding } from '../src/wait/wait.verb.ts';
import type { Effect as EffectOf } from 'effect/Effect';
import type { Run } from '../src/run.ts';
import type { PlaceService } from '../src/place/place.store.ts';
import type { StoreRoot } from '../src/config/root.store.ts';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { decidedOn, decisionOn, offeredBy, offeredOn } from './screens.ts';
import { staged, story, type Board } from './story.ts';
import { argvOf, codesOf, linesOf, names, refusedFor } from './assessed.ts';
import { storeGiven } from './config-given.ts';
import {
  acceptRun,
  advanceRun,
  BY_CAP,
  approveRun,
  countsLine,
  decideRun,
  forgetRun,
  hold,
  holdRefusal,
  holdWord,
  prune,
  retryRun,
  roundDueNote,
  roundRun,
  sayRun,
  OWNER,
  startRun,
  unhold,
  WHY_CAP,
  runWith,
} from '../src/runner.ts';
import { howOf } from '../src/summary/how.verb.ts';
import { runsSummarized } from '../src/summary/summary.verb.ts';
import { kindOf } from '../src/run-state/run-state.ts';
import { EngineService as RunsEngine } from '../src/runtime-client.ts';
import { Effect as RunsEffect } from 'effect';
import { passStanding } from '../src/standing/standing.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';
import { listedRow, stepRow, told } from './typed.ts';
import { onYouWords, shownNote, shownStatus, type Listing, type RunsListed } from '../src/list/list.ts';
import { holdNeedsYou } from '../src/wait/wait.ts';

const ROOT = scratch('wf-hold-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };

/** Every run's summary, as the whole list judges it (`runsSummarized`), read through the informer and filings `kept` hands. */
const RUNS = {
  handler: (_args: object, kept?: Parameters<typeof howOf>[0]) =>
    RunsEffect.gen(function* () {
      return yield* runsSummarized(yield* RunsEngine, yield* howOf(kept));
    }),
};
/** A command line as a person types it: a verb the client holds on its entry's handler, its lines said (`told`); else `main`. */
const stage = staged({ runWith, main: told, engineOf, env: ENV });

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const world = () => stage.place().world;
const holdText = (id: string) => markerText(ROOT, id, 'hold');
/** A pass's read of where every run's branches stand, written to `standing.json` as the tick writes it: what `nemia get runs` reads. */
const aPass = (e: Engine) => stage.runWith(e, passStanding(listRuns(ROOT)));
/** One pass of the tick over `run`, as read now or as given. */
const tick = (b: Board, run: Run | string) => stage.runWith(b.e, advanceRun(typeof run === 'string' ? runRecord(ROOT, run) : run));

/**
 * The hold on `id` made one that code older than `nemia hold --by` wrote: its file without `by`, which every screen says as the plain
 * `held until <run> succeeds`.
 */
const asOlder = (id: string) => {
  const { by, ...older } = JSON.parse(holdText(id) ?? '') as { by?: string };
  assert.equal(by, os.userInfo().username, `a hold put with no --by is put by the OS user`);
  plantMarker(ROOT, id, 'hold', JSON.stringify(older, null, 2));
};

/** A repository with one commit. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  world().repository(repo, { 'README.md': 'readme\n' });
  return repo;
};
/** A workflow folder of these files, by name. */
const folderOf = (prefix: string, files: Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(ROOT, prefix));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, file), text);
  return dir;
};
/** A workflow of one step, `implement`. */
const oneStep = () => folderOf('one-', { 'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n' });
/** Two steps, `implement` at its gate and `review` after it. */
const gated = () =>
  folderOf('gated-', {
    'implement.md': '---\nkind: step\nplace: git\ngate: true\n---\nimplement it\n',
    'review.md': '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n',
  });
/** Two steps, `implement` and `review` after it. */
const twoSteps = () =>
  folderOf('two-', {
    'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n',
    'review.md': '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n',
  });
/** Four steps: `a` and `b`, each with a check, `d` with none, and `c` after `d`. */
const twoChecks = () =>
  folderOf('checks-', {
    'a.md': '---\nkind: step\nplace: git\ncheck: npm test\n---\ndo a\n',
    'b.md': '---\nkind: step\nplace: git\ncheck: npm test\n---\ndo b\n',
    'd.md': '---\nkind: step\nplace: git\n---\ndo d\n',
    'c.md': '---\nkind: step\nafter: d\nplace: git\n---\ndo c\n',
  });
/** A loop: `implement`, then `review`, which may send it back once. */
const looping = () =>
  folderOf('loop-', {
    'implement.md': '---\nkind: step\nplace: git\n---\nimplement it\n',
    'review.md': '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\nrounds: 1\n---\nreview it\n',
    'review.schema.json': JSON.stringify({
      type: 'object',
      properties: { again: { type: 'boolean' } },
      required: ['again'],
      additionalProperties: false,
    }),
  });

/** `file` committed in the checkout `wt`, as a session commits its work. */
const committed = (wt: string, file: string) => {
  fs.writeFileSync(path.join(wt, file), 'export const done = true;\n');
  world().commit(wt, `add ${file}`);
};
/** `branch` merged into `repo`'s checkout and committed, as a person merges a result by hand. */
const mergedByHand = (repo: string, branch: string) => {
  world().stage(repo, branch);
  world().commit(repo, 'merge');
};

/** A run of `oneStep` in `repo`, its step filed, a file committed on its branch and signed off: merged into main with `merged`. */
const aDone = async (b: Board, repo: string, { merged = false } = {}) => {
  const run = await stage.runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: oneStep() }));
  await tick(b, run.id);
  committed(runRecord(ROOT, run.id).steps.implement.workspace!, `fix-${run.id}.ts`);
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  await tick(b, run.id);
  if (merged) mergedByHand(repo, runRecord(ROOT, run.id).steps.implement.branch!);
  return run;
};
/** A run of `oneStep` in `repo`, its step filed and still running. */
const aRunning = async (b: Board, repo: string) => {
  const run = await stage.runPlaced(startRun({ brief: 'still going', repo, workflowDir: oneStep() }));
  await tick(b, run.id);
  return run;
};
/** A run of `workflowDir` in `repo`, started and not yet ticked. */
const aStarted = (repo: string, brief: string, workflowDir = oneStep(), more: Partial<Parameters<typeof startRun>[0]> = {}) =>
  stage.runPlaced(startRun({ brief, repo, workflowDir, ...more }));

/** `nemia <verb>`, through the CLI, as a person types it: the lines it printed, and the error it ended with, if it did. */
const typed = async (t: Finishes, ...argv: string[]) => {
  const log = vi.spyOn(console, 'log');
  const printed = () => log.mock.calls.map((a) => a.join(' ')).join('\n');
  try {
    await stage.main(argv);
    return { printed: printed(), error: undefined };
  } catch (err) {
    return { printed: printed(), error: err as Error & { exitCode?: number; _tag?: string } };
  } finally {
    log.mockRestore();
  }
};
/** What `nemia hold` answers, as the client prints it: the run, whether its hold was lifted, and the hold. */
type Held = { id: string; lifted: boolean; hold: { until: string[]; why?: string; by?: string } };

/** `nemia hold <argv>` on its entry's handler, as the api runs it: what it answers. */
const holdTyped = async (...argv: string[]) => (await stage.main(['hold', ...argv])) as Held;

/** `nemia <verb>` answered, refused by nothing. */
const said = async (t: TestContext, ...argv: string[]) => {
  const { error } = await typed(t, ...argv);
  assert.equal(error, undefined, `nemia ${argv.join(' ')}: ${error?.message}`);
};

/**
 * `nemia get runs <id>` on its entry's handler, as the api runs it: run `id`'s record and its listing, out of what it answers
 * (`RunsListed`).
 */
const listed = async (id: string) => {
  const all = (await stage.main(['ls', id])) as RunsListed;
  const listing = listedRow(all, id);
  return { run: all.runs.find((r) => r.run.id === id)!.run, listing } satisfies { run: Run; listing: Listing };
};
/**
 * What a run's listing says of its hold: its word (`holdWord`, which says too when every run it names has landed) and whether it is on
 * you (`holdNeedsYou`); undefined where nothing holds the run.
 */
const holdSaid = ({ run, listing }: { run: Run; listing: Listing }) =>
  listing.holding && { word: holdWord(listing.holding, run.hold), onYou: holdNeedsYou(listing.holding) };
/** What a run's listing asks of a person, by name (`onYouWords`, `approve <step>` at a gate). */
const onYou = async (id: string) => onYouWords((await listed(id)).listing);
/** Each step's word and note in a run's listing, as a person reads them beside its name (`shownStatus`, `shownNote`). */
const stepWords = (listing: Listing) => JSON.stringify(listing.steps.map((row) => [row.name, shownStatus(row), shownNote(row)]));
/**
 * A run's listing asks nothing of anyone and offers no verb: no step waiting on you, no run it waits on that would make it so, nothing to
 * decide, and no `nemia approve|retry|round|accept` in any step's word or note.
 */
const asksNothing = (listing: Listing) => {
  assert.deepEqual([listing.waitingOnYou, listing.waiting, listing.toDecide], [[], [], undefined], stepWords(listing));
  assert.doesNotMatch(stepWords(listing), VERBS);
};
const VERBS = /nemia (approve|retry|round|accept) /;

/** Run `id`'s decision on this file's stage, as the api serves it (`RunDecision`). */
const decision = async (id: string) => (await decisionOn(stage, id)).decision;
/** Run `id`'s decision as one text, for what it says and does not say. */
const decisionText = async (id: string) => JSON.stringify(await decision(id));
/** The looping steps of run `id` out of rounds, waiting on you (`Decided`'s `exhausted`); none where it awaits nobody. */
const exhaustedOf = async (id: string) => {
  const d = (await decidedOn(stage, id)).decision;
  return (d.kind === 'awaiting' ? d.exhausted : []) satisfies string[];
};

/** `text` as a pattern that matches it and nothing else inside a line. */
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A run at its gate on `b`: `implement` signed, `review` held back by the gate. */
const atItsGate = async (b: Board, repo: string, brief: string) => {
  const run = await aStarted(repo, brief, gated());
  await tick(b, run.id);
  b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
  await tick(b, run.id);
  return run;
};

describe('a run held until another succeeds: said by every screen with why and who, nothing filed nor asked while it stands, and lifted by the tick when it lands', () => {
  const outer = outlived();
  let b!: Board;
  let repo!: string;
  let target!: import('../src/start/start.verb.ts').StartedRun;
  let user!: string;
  let words!: string;
  beforeAll(async () => {
    const t = teardowns();
    b = stage.board();
    repo = aRepo();
    target = await aRunning(b, repo);
    user = os.userInfo().username;
    words = `held until ${target.id} succeeds (why: merge conflicts in five files; by operator)`;
    return t.end;
  });
  const s = story(test);
  const why = ['--why', 'merge conflicts in five files', '--by', 'operator'];
  let run = { id: '' } as Run;
  s.test('`nemia hold <run> --until <run>` answers the hold, put by the OS user, and writes no why', async () => {
    run = await aStarted(repo, 'waits for the target');
    const put = await holdTyped(run.id, '--until', target.id);
    assert.deepEqual([put.id, put.lifted, put.hold.until, put.hold.by, put.hold.why], [run.id, false, [target.id], user, undefined]);
    const file = JSON.parse(holdText(run.id) ?? '') as Record<string, unknown>;
    assert.deepEqual(Object.keys(file), ['at', 'until', 'by'], 'a hold put with no --why writes no why');
    assert.equal(file.by, user, 'nor --by: it is put by the OS user');
  });
  s.test("`--why` and `--by` write the person's why, one line, and who they are into the file, and say them back", async (sub) => {
    const withWords = await aStarted(repo, 'held with words');
    const put = await holdTyped(withWords.id, '--until', target.id, '--why', '  two\n words ', '--by', 'operator');
    assert.deepEqual((({ why: w, by }) => ({ why: w, by }))(JSON.parse(holdText(withWords.id) ?? '') as Record<string, unknown>), {
      why: 'two words',
      by: 'operator',
    });
    assert.deepEqual([put.hold.until, put.hold.why, put.hold.by], [[target.id], 'two words', 'operator'], 'what nemia hold says back');
    const plain = await aStarted(repo, 'held with none');
    await said(sub, 'hold', plain.id, '--until=' + target.id, '--why=it waits');
    assert.equal(runRecord(ROOT, plain.id).hold?.why, 'it waits', '--why=<words> is --why <words>');
    await said(sub, 'hold', plain.id, '--off');
    await said(sub, 'hold', plain.id, '--until', target.id);
    assert.deepEqual(
      Object.keys(JSON.parse(holdText(plain.id) ?? '') as object),
      ['at', 'until', 'by'],
      'held again with no --why after a lift: no why of the lifted hold survives',
    );
    const nameless = await aStarted(repo, 'held by a user the system cannot name');
    // oxlint-disable-next-line landmines-testing/no-test-doubles -- a user the system cannot name, no seam gives
    vi.spyOn(os, 'userInfo').mockImplementation(() => {
      throw new Error('ENOENT: no such file or directory, uv_os_get_passwd');
    });
    await said(sub, 'hold', nameless.id, '--until', target.id, '--why', 'w');
    assert.deepEqual(Object.keys(JSON.parse(holdText(nameless.id) ?? '') as object), ['at', 'until', 'why']);
  });
  s.test(
    'a held run files nothing, and the feed says the hold — its words where it has them — and not that the run waits on you',
    async () => {
      asOlder(run.id);
      await tick(b, run.id);
      const quiet = await tick(b, run.id);
      assert.ok(!b.filings.includes(`${run.id}-implement`), 'nothing filed while held');
      assert.equal(quiet.feed.run.note, `held until ${target.id} succeeds`, 'a hold older code wrote: the plain line');
      const worded = await aStarted(repo, 'held before it files');
      assert.equal((await typed(outer, 'hold', worded.id, '--until', target.id, ...why)).error, undefined);
      assert.equal((await tick(b, worded.id)).feed.run.note, words, "the feed's note says the words");
    },
  );
  s.test('`nemia get runs` and the decision say the hold and how to lift it', async () => {
    await aPass(b.e);
    const ls = await listed(run.id);
    assert.deepEqual(ls.listing.holding, [{ run: target.id }], 'held until the target, which may still succeed');
    assert.deepEqual(holdSaid(ls), { word: `held until ${target.id} succeeds`, onYou: false });
    const held = await decision(run.id);
    assert.ok('holding' in held && held.holding !== undefined && !('waiting' in held), JSON.stringify(held));
    assert.equal(held.holding.word, `held until ${target.id} succeeds`);
    names(held.holding.message, run.id, target.id);
  });
  s.test('a hold written between the read and the filing holds: the pass checks the file at the filing', async () => {
    const other = await aStarted(repo, 'read before its hold');
    const stale = runRecord(ROOT, other.id);
    plantMarker(ROOT, other.id, 'hold', JSON.stringify({ at: 'by hand', until: [target.id] }));
    await tick(b, stale);
    assert.ok(!b.filings.includes(`${other.id}-implement`), 'a run read before the hold was put is not filed on that read');
  });
  s.test(
    'REFUSED while held: an approval and a retry — `nemia get runs` and the decision offer neither, but say the hold, with its words; the gate is asked again once it lifts',
    async (sub) => {
      const atGate = await atItsGate(b, repo, 'at its gate');
      assert.deepEqual(await onYou(atGate.id), ['approve implement'], 'the gate is asked before');
      const olderGate = await atItsGate(b, repo, 'at its gate, held by older code');
      await said(sub, 'hold', atGate.id, '--until', target.id, ...why);
      await said(sub, 'hold', olderGate.id, '--until', target.id);
      asOlder(olderGate.id);
      await assert.rejects(
        stage.runWith(b.e, approveRun(atGate.id, 'implement')),
        refusedFor('Conflict', 'RunHeld', { kind: 'Run', name: atGate.id }),
      );
      await assert.rejects(
        stage.runWith(b.e, retryRun(atGate.id, 'implement', { mode: 'continue', message: 'change it' })),
        refusedFor('Conflict', 'RunHeld', { kind: 'Run', name: atGate.id }),
      );
      await aPass(b.e);
      const ls = await listed(atGate.id);
      asksNothing(ls.listing);
      assert.deepEqual(holdSaid(ls), { word: words, onYou: false });
      assert.match(stepRow(ls.listing, 'implement').note ?? '', new RegExp(`${literal(words)}; its approval is asked once the hold lifts`));
      const olderLs = await listed(olderGate.id);
      assert.deepEqual(holdSaid(olderLs), { word: `held until ${target.id} succeeds`, onYou: false });
      assert.match(
        stepRow(olderLs.listing, 'implement').note ?? '',
        new RegExp(`held until ${target.id} succeeds; its approval is asked once the hold lifts`),
      );
      const screen = await decision(atGate.id);
      const text = JSON.stringify(screen);
      assert.doesNotMatch(text, /waiting on you|AWAITING APPROVAL/, text);
      assert.doesNotMatch(text, VERBS, text);
      assert.equal('holding' in screen ? screen.holding?.word : text, words, 'the hold, in its words');
      const older = await decision(olderGate.id);
      assert.equal('holding' in older ? older.holding?.word : JSON.stringify(older), `held until ${target.id} succeeds`);
      const d = await stage.runWith(b.e, decideRun(atGate.id));
      assert.deepEqual([d.retrying, d.rounding], [[], []]);
      assert.deepEqual(await offeredOn(stage, atGate.id), []);
      assert.deepEqual(
        d.gates,
        { implement: `awaiting approval:  ${words}; its approval is asked once the hold lifts` },
        'the gate stays on the record, said with no verb',
      );
      assert.deepEqual(d.holding, [{ run: target.id }]);
      assert.deepEqual((await stage.runWith(b.e, decideRun(olderGate.id))).gates, {
        implement: `awaiting approval:  held until ${target.id} succeeds; its approval is asked once the hold lifts`,
      });
      const approvals = path.join(ROOT, 'runs', `${atGate.id}.approvals`);
      fs.mkdirSync(approvals, { recursive: true });
      fs.writeFileSync(path.join(approvals, 'implement'), JSON.stringify({ at: new Date().toISOString(), step: 'implement' }));
      await tick(b, atGate.id);
      assert.ok(!b.filings.includes(`${atGate.id}-review`), 'a pass files nothing on an approval written by hand beside the hold');
      fs.rmSync(approvals, { recursive: true });
      assert.equal((await holdTyped(atGate.id, '--off')).lifted, true);
      assert.deepEqual(await onYou(atGate.id), ['approve implement'], 'lifted by hand, the gate is asked again');
      assert.match(await decisionText(atGate.id), new RegExp(`nemia approve ${atGate.id} implement`));
    },
  );
  s.test(
    'REFUSED while held: a loop out of rounds is offered neither once more nor enough, and both are refused; asked again on the lift',
    async (sub) => {
      const loop = await outOfRounds(b, repo);
      assert.deepEqual(await exhaustedOf(loop.id), ['review'], 'out of rounds, waiting on you');
      await said(sub, 'hold', loop.id, '--until', target.id);
      await assert.rejects(
        stage.runWith(b.e, roundRun(loop.id, 'review')),
        refusedFor('Conflict', 'RunHeld', { kind: 'Run', name: loop.id }),
      );
      await assert.rejects(
        stage.runWith(b.e, acceptRun(loop.id, 'review', 'as it stands')),
        refusedFor('Conflict', 'RunHeld', { kind: 'Run', name: loop.id }),
      );
      const loopScreen = await decisionText(loop.id);
      assert.deepEqual(await exhaustedOf(loop.id), [], 'held: no round is out on you');
      assert.doesNotMatch(loopScreen, /waiting on you|ROUNDS EXHAUSTED/, loopScreen);
      assert.doesNotMatch(loopScreen, VERBS, loopScreen);
      asksNothing((await listed(loop.id)).listing);
      assert.equal((await stage.runWith(b.e, unhold(loop.id))).run.id, loop.id);
      assert.deepEqual(await exhaustedOf(loop.id), ['review'], 'asked again on the lift');
    },
  );
  s.test(
    "a blocked step's question stays on its record while the run is held, asked of nobody, and is asked again once the hold lifts",
    async () => {
      const asking = await aStarted(repo, 'asks a question', twoSteps());
      await tick(b, asking.id);
      b.settle(`${asking.id}-implement`, 'succeeded', { ...SIGNED, outcome: 'blocked', needs: 'which colour?' });
      await tick(b, asking.id);
      assert.deepEqual(await onYou(asking.id), ['implement']);
      await stage.runWith(b.e, hold(asking.id, [target.id]));
      asksNothing((await listed(asking.id)).listing);
      const screen = await decisionText(asking.id);
      assert.doesNotMatch(screen, /waiting on you|BLOCKED/, screen);
      assert.doesNotMatch(screen, VERBS, screen);
      assert.equal((await stage.runWith(b.e, decideRun(asking.id))).decision.kind, 'running');
      assert.equal(runRecord(ROOT, asking.id).steps.implement.taskId, `${asking.id}-implement`, 'the step and its closeout are untouched');
      plantAsk(ROOT, asking.id, 'retry-implement-2', JSON.stringify({ mode: 'continue' }));
      const filings = [...b.filings];
      const pass = await tick(b, asking.id);
      assert.deepEqual(
        [pass.unreachable, pass.tried, b.filings],
        [['review'], [], filings],
        'a try written by hand beside the hold is no try due: nothing is filed, and what the blocked step stops is still read as stopped',
      );
      const beside = (await listed(asking.id)).listing;
      assert.doesNotMatch(stepWords(beside), /asked|files it/, 'no try is said to be due');
      asksNothing(beside);
      const back = await stage.runWith(b.e, takeBackAsk(asking.id, 'try', 'implement'));
      assert.equal(back.key.n, 2, 'the try written by hand is taken back, set aside');
      await stage.runWith(b.e, unhold(asking.id));
      assert.deepEqual(await onYou(asking.id), ['implement']);
      const asked = (await decidedOn(stage, asking.id)).closeouts.implement;
      assert.equal(asked && !('error' in asked) ? asked.needs : asked, 'which colour?');
      assert.deepEqual((await decidedOn(stage, asking.id)).decision.kind, 'awaiting', "its question is the person's again");
    },
  );
  s.test('REFUSED while held or pruned: nemia say to a step that has settled offers no nemia retry, which either refuses', async () => {
    const done = await aDone(b, repo);
    const blocked = await aRunning(b, repo);
    b.settle(`${blocked.id}-implement`, 'succeeded', { ...SIGNED, outcome: 'blocked', needs: 'a word' });
    await tick(b, blocked.id);
    await assert.rejects(
      stage.runWith(b.e, sayRun(blocked.id, 'implement', 'hello', { caller: OWNER })),
      refusedFor('Conflict', 'SessionEnded', { field: 'steps[implement]' }),
      'offered before the hold on a step that signed off blocked: settled, and the run not finished, so it may be held',
    );
    await stage.runWith(b.e, hold(blocked.id, [target.id]));
    await assert.rejects(
      stage.runWith(b.e, sayRun(blocked.id, 'implement', 'hello', { caller: OWNER })),
      (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
        assert.equal(err.exitCode, 2);
        assert.equal(err._tag, 'Conflict');
        assert.deepEqual(err.details, { kind: 'Run', name: blocked.id, causes: [{ reason: 'SessionEnded', field: 'steps[implement]' }] });
        return true;
      },
    );
    await stage.runWith(b.e, unhold(blocked.id));
    assert.equal((await stage.runWith(b.e, prune(done.id, { yes: true, unmerged: true }))).kind, 'pruned');
    await assert.rejects(
      stage.runWith(b.e, sayRun(done.id, 'implement', 'hello', { caller: OWNER })),
      (err: Error & { _tag?: string; details?: unknown }) => {
        assert.equal(err._tag, 'Conflict');
        assert.deepEqual(err.details, { kind: 'Run', name: done.id, causes: [{ reason: 'RunPruned', field: 'steps[implement]' }] });
        return true;
      },
    );
  });
  s.test(
    'the whole decision of a run held while its step runs, once a pass has read where the run it names stands, of one waiting --after another, alone and with a hold beside, and of one held until a run that was cancelled',
    async (sub) => {
      const parent = await aRunning(b, repo);
      const cancelled = await aRunning(b, repo);
      const going = await aRunning(b, repo);
      await stage.runWith(b.e, hold(going.id, [cancelled.id]));
      asOlder(going.id);
      await aPass(b.e);
      const read = await decisionOn(stage, going.id);
      const word = (w: { word: string; message: string | null; waitingOnYou: boolean } | undefined) =>
        w && [w.word, w.message, w.waitingOnYou];
      assert.deepEqual('holding' in read.decision && !('waiting' in read.decision) ? word(read.decision.holding) : read.decision, [
        `held until ${cancelled.id} succeeds`,
        `nothing of ${going.id} is filed, and nothing is asked of you, until ${cancelled.id} has succeeded`,
        false,
      ]);
      assert.deepEqual(read.decided?.decision, { kind: 'running', waiting: ['implement'] }, 'what still runs');
      const child = await aStarted(repo, 'after the parent', oneStep(), { after: [parent.id] });
      const waiting = [
        `waiting on ${parent.id}`,
        `nothing of ${child.id} is filed until ${parent.id} has succeeded; nothing to decide yet`,
        false,
      ];
      const alone = await decision(child.id);
      assert.deepEqual(['waiting' in alone ? word(alone.waiting) : alone, 'holding' in alone], [waiting, false]);
      await stage.runWith(b.e, hold(child.id, [cancelled.id]));
      asOlder(child.id);
      const beside = await decision(child.id);
      assert.deepEqual(
        ['waiting' in beside ? word(beside.waiting) : beside, 'holding' in beside ? beside.holding?.word : null],
        [waiting, `held until ${cancelled.id} succeeds`],
        'the wait, and the hold beside it',
      );
      assert.equal('holding' in beside ? beside.holding?.waitingOnYou : true, false, 'a hold on a run still going is on nobody');
      const worded = await aStarted(repo, 'after the parent, held with words', oneStep(), { after: [parent.id] });
      await said(sub, 'hold', worded.id, '--until', target.id, ...why);
      const wordedHeld = await decision(worded.id);
      assert.deepEqual(['waiting' in wordedHeld, 'holding' in wordedHeld ? wordedHeld.holding?.word : null], [true, words]);
      await said(sub, 'cancel', cancelled.id);
      const at = runRecord(ROOT, cancelled.id).cancelledAt!;
      const resolve = await decision(child.id);
      assert.deepEqual(
        ['waiting' in resolve ? word(resolve.waiting) : resolve, 'holding' in resolve ? word(resolve.holding) : null],
        [waiting, [`held until ${cancelled.id} (cancelled) succeeds`, null, true]],
      );
      const [stop] = 'holding' in resolve ? (resolve.holding?.blockers ?? []) : [];
      assert.equal(stop?.reason, 'RunCancelled');
      assert.deepEqual(linesOf(stop), [`nemia release ${cancelled.id}`, `nemia hold ${child.id} --off`, `nemia cancel ${child.id}`]);
      assert.deepEqual(await decision(cancelled.id), { nothing: `cancelled at ${at} — nothing to decide` });
    },
  );
  s.test(
    'the tick lifts the hold on the pass that reads the run it names succeeded, merged or not, and the run goes on on that pass',
    async () => {
      const wt = runRecord(ROOT, target.id).steps.implement.workspace!;
      committed(wt, 'target.ts');
      await tick(b, run.id);
      assert.ok(holdText(run.id) !== undefined && !b.filings.includes(`${run.id}-implement`), 'still at work has not succeeded');
      b.settle(`${target.id}-implement`, 'succeeded', SIGNED);
      await tick(b, target.id);
      const given = runRecord(ROOT, run.id);
      const lifted = await tick(b, given);
      const kept = runRecord(ROOT, run.id).lifted;
      assert.deepEqual(kept?.at(-1)?.until, [target.id]);
      assert.deepEqual(given.lifted, kept, 'what the pass judges the run by after its lift is what the store keeps');
      assert.ok(lifted.notes.includes(`the hold is lifted: ${target.id} has succeeded or been released`), lifted.notes.join('\n'));
      assert.ok(!(holdText(run.id) !== undefined), 'the hold file is gone');
      assert.ok(b.filings.includes(`${run.id}-implement`), 'and the run went on on the same pass');
      assert.equal(runRecord(ROOT, run.id).hold, undefined);
    },
  );
  s.test('a hold until a failed run tries again the step that broke it, never one before it that asks a question', async () => {
    const steps = { 'ask.md': '---\nkind: step\nplace: git\n---\nask it\n', 'implement.md': '---\nkind: step\nplace: git\n---\ndo it\n' };
    const other = await aStarted(repo, 'asks, and fails', folderOf('asks-', steps));
    await tick(b, other.id);
    b.settle(`${other.id}-ask`, 'succeeded', { ...SIGNED, outcome: 'blocked', needs: 'Which one?' });
    b.settle(`${other.id}-implement`, 'failed');
    await tick(b, other.id);
    const heldOn = await aStarted(repo, 'waits for both');
    await stage.runWith(b.e, hold(heldOn.id, [other.id]));
    const d = await decision(heldOn.id);
    const stop = 'holding' in d ? d.holding?.blockers?.[0] : undefined;
    assert.equal(stop?.reason, 'RunFailed');
    assert.equal(linesOf(stop)[0], `nemia retry ${other.id} implement`);
  });
  s.test(
    'each fix of a hold until a cancelled run, sent as it is served, moves the held run: let go, lifted, or called off',
    async (sub) => {
      const stopped = async () => {
        const other = await aRunning(b, repo);
        const heldOn = await aStarted(repo, 'waits for the other');
        await stage.runWith(b.e, hold(heldOn.id, [other.id]));
        await said(sub, 'cancel', other.id);
        const d = await decision(heldOn.id);
        const stop = 'holding' in d ? d.holding?.blockers?.[0] : undefined;
        return { other: other.id, held: heldOn.id, press: (line: string) => stage.main(argvOf(stop, line)) };
      };
      const goesOn = async (id: string) => {
        await tick(b, id);
        assert.equal(holdText(id), undefined, `${id} is held no more`);
        assert.ok(b.filings.includes(`${id}-implement`), `${id} goes on`);
      };
      const freed = await stopped();
      await freed.press(`nemia release ${freed.other}`);
      await goesOn(freed.held);
      const lifted = await stopped();
      await lifted.press(`nemia hold ${lifted.held} --off`);
      await goesOn(lifted.held);
      const off = await stopped();
      await off.press(`nemia cancel ${off.held}`);
      assert.ok(runRecord(ROOT, off.held).cancelledAt, 'the held run is called off');
    },
  );
  s.test(
    'REFUSED: nemia delete runs of a run another holds on names the hold to lift; nemia delete runs of a held run takes its hold with it',
    async (sub) => {
      const other = await aRunning(b, repo);
      const heldOn = await aStarted(repo, 'waits for the other');
      await stage.runWith(b.e, hold(heldOn.id, [other.id]));
      asOlder(heldOn.id);
      await said(sub, 'cancel', other.id);
      b.settle(`${other.id}-implement`, 'stopped');
      const refusedRm = await stage.runWith(b.e, forgetRun(other.id, {}));
      assert.equal(refusedRm.kind, 'refused');
      names(refusedRm.refusal, `${heldOn.id} is held until it succeeds`, `nemia hold ${heldOn.id} --off`);
      const ls = await listed(heldOn.id);
      assert.deepEqual(holdSaid(ls), { word: `held until ${other.id} (cancelled) succeeds`, onYou: true });
      const never = await decision(heldOn.id);
      const offered = 'holding' in never ? (never.holding?.blockers ?? []).flatMap(linesOf) : [];
      assert.deepEqual(offered.slice(1), [`nemia hold ${heldOn.id} --off`, `nemia cancel ${heldOn.id}`]);
      await said(sub, 'cancel', heldOn.id);
      assert.equal((await stage.runWith(b.e, forgetRun(heldOn.id, {}))).kind, 'forgotten');
      assert.ok(!(holdText(heldOn.id) !== undefined), 'the hold went with the run');
      assert.equal((await stage.runWith(b.e, forgetRun(other.id, {}))).kind, 'forgotten');
    },
  );
});

/** `plan`, declaring `open`, a field of questions, then `implement` after it. */
const planned = () =>
  folderOf('plan-', {
    'plan.md': '---\nkind: step\nplace: git\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': JSON.stringify({
      type: 'object',
      properties: { open: { 'x-shape': 'questions', description: 'What is undecided.' } },
      required: ['open'],
      additionalProperties: false,
    }),
    'implement.md': '---\nkind: step\nafter: plan\nplace: git\n---\nimplement it\n',
  });
const CUT = {
  title: 'How is the card cut?',
  body: 'It is big.',
  options: [
    { label: 'one card', meaning: 'All at once.' },
    { label: 'two cards', meaning: 'The shape first.' },
  ],
  recommended: 'two cards',
  multiple: false,
};

test('a run held until another, its step at a gate, is listed in flight while the hold stands, and waits on you again once it is lifted', async () => {
  const b = stage.board();
  const repo = aRepo();
  const target = await aRunning(b, repo);
  const run = await atItsGate(b, repo, 'waits at its gate');
  const summary = async () => (await stage.runWith(b.e, RUNS.handler({}))).find((r) => r.id === run.id)!;
  assert.equal(kindOf(await summary()), 'waiting');
  await holdTyped(run.id, '--until', target.id);
  await tick(b, run.id);
  assert.equal(kindOf(await summary()), 'inFlight');
  const { at: from } = runRecord(ROOT, run.id).hold!;
  await holdTyped(run.id, '--off');
  assert.equal(kindOf(await summary()), 'waiting');
  const [lifted, ...others] = runRecord(ROOT, run.id).lifted ?? [];
  assert.deepEqual([lifted?.from, lifted?.until, others], [from, [target.id], []], 'the record says since when it was held, and for what');
  assert.ok(Date.parse(lifted.to) >= Date.parse(from));
});

describe('a run held until a person lifts it: no run named, nothing asked nor filed while it stands, a restart keeps it, and only --off puts its questions back', () => {
  let b!: Board;
  let repo!: string;
  let user!: string;
  let words!: string;
  beforeAll(() => {
    const t = teardowns();
    b = stage.board();
    repo = aRepo();
    user = os.userInfo().username;
    words = `held until a person lifts it (why: ${why}; by ${user})`;
    return t.end;
  });
  const s = story(test);
  const why = 'folded into the microVM intake (hotz)';
  const summaryOf = async (id: string) => {
    const all = await stage.runWith(b.e, RUNS.handler({}));
    const found = all.find((r) => r.id === id);
    assert.ok(found, `${id} is listed`);
    return found;
  };
  let id = '';
  s.test("a run blocked at its step's questions waits on you", async () => {
    id = (await aStarted(repo, 'plan the flag', planned())).id;
    await tick(b, id);
    b.settle(`${id}-plan`, 'succeeded', { outcome: 'blocked', summary: 'Half.', artifacts: [], needs: 'One question.', open: [CUT] });
    await tick(b, id);
    await aPass(b.e);
    assert.deepEqual((await listed(id)).listing.waitingOnYou, ['plan']);
    assert.deepEqual((await summaryOf(id)).waitingOnYou, ['plan']);
  });
  s.test('`nemia hold <run> --why` with no --until holds it, and writes a hold that names no run', async () => {
    const put = await holdTyped(id, '--why', why);
    assert.deepEqual([put.hold.until, put.hold.why], [[], why], 'held until a person lifts it, and why');
    assert.deepEqual((JSON.parse(holdText(id) ?? '') as { until: unknown }).until, []);
  });
  s.test('the decision, `nemia get runs` and the summary say it is held and why, and ask nothing', async () => {
    await aPass(b.e);
    const held = await decision(id);
    const screen = JSON.stringify(held);
    assert.equal('holding' in held ? held.holding?.word : screen, words);
    assert.doesNotMatch(screen, /waiting on you|How is the card cut\?/, screen);
    assert.doesNotMatch(screen, VERBS, screen);
    const ls = await listed(id);
    assert.deepEqual(ls.listing.holding, [], 'a hold that names no run');
    assert.deepEqual(holdSaid(ls), { word: words, onYou: false });
    assert.deepEqual([ls.listing.waitingOnYou, ls.listing.waiting], [[], []], 'nothing waits on you');
    const summary = await summaryOf(id);
    assert.equal(summary.holding?.waitingOnYou, false);
    assert.deepEqual(summary.holding?.runs, []);
    assert.equal(summary.holding?.word, words);
    assert.deepEqual([summary.reason, summary.on], ['Waiting', 'hold'], 'it waits on the hold, which names no run');
    assert.deepEqual(summary.waitingOnYou, []);
    assert.equal(summary.moving, false, 'a hold no tick lifts does not move');
  });
  s.test('ticks file nothing, and no tick lifts it: the run read afresh, as a restarted daemon reads it, is still held', async () => {
    const filed = b.filings.length;
    for (let i = 0; i < 5; i++) await tick(b, id);
    assert.equal(b.filings.length, filed, 'nothing filed while held');
    assert.ok(holdText(id) !== undefined, 'the hold stands');
    assert.deepEqual(runRecord(ROOT, id).hold?.until, []);
    assert.equal(runRecord(ROOT, id).hold?.why, why);
  });
  s.test("`nemia hold <run> --off` lifts it, and its questions are the person's again", async (sub) => {
    await said(sub, 'hold', id, '--off');
    await tick(b, id);
    await aPass(b.e);
    const lifted = await decidedOn(stage, id);
    assert.deepEqual(
      lifted.decision.kind === 'awaiting' ? lifted.decision.awaitingAnswer : lifted.decision,
      ['plan'],
      'the run awaits the answer to its questions again',
    );
    assert.match(JSON.stringify(lifted.closeouts.plan), /How is the card cut\?/, 'its question is on the step it asks of');
    assert.deepEqual((await summaryOf(id)).waitingOnYou, ['plan']);
  });
  s.test('a folder run takes a hold that names no run, and --off lifts it', async (sub) => {
    const dir = folderOf('folder-', { 'implement.md': '---\nkind: step\nplace: folder\n---\nimplement it\n' });
    const folder = await stage.runPlaced(
      startRun({ brief: 'in a folder', repo: fs.mkdtempSync(path.join(ROOT, 'plain-')), workflowDir: dir }),
    );
    const filed = b.filings.length;
    await said(sub, 'hold', folder.id, '--why', 'parked');
    for (let i = 0; i < 2; i++) await tick(b, folder.id);
    assert.equal(b.filings.length, filed, 'nothing of the held folder run filed');
    await said(sub, 'hold', folder.id, '--off');
    await tick(b, folder.id);
    assert.ok(b.filings.includes(`${folder.id}-implement`), 'filed once lifted');
  });
});

describe('REFUSED by name at shipped defaults: what `nemia hold` refuses — its arguments, the runs it names, the run it holds, its words — exit 2, and no hold written', () => {
  const outer = outlived();
  let heldBefore!: string[];
  let b!: Board;
  let repo!: string;
  let target!: import('../src/start/start.verb.ts').StartedRun;
  let run!: import('../src/start/start.verb.ts').StartedRun;
  let other!: import('../src/start/start.verb.ts').StartedRun;
  let landed!: import('../src/start/start.verb.ts').StartedRun;
  let done!: import('../src/start/start.verb.ts').StartedRun;
  let called!: import('../src/start/start.verb.ts').StartedRun;
  let already!: import('../src/start/start.verb.ts').StartedRun;
  let worded!: import('../src/start/start.verb.ts').StartedRun;
  let folder!: import('../src/start/start.verb.ts').StartedRun;
  let before!: string;
  let held!: string[];
  let id!: string;
  let u!: string[];
  beforeAll(async () => {
    const t = teardowns();
    heldBefore = holdFiles();
    b = stage.board();
    repo = aRepo();
    target = await aRunning(b, repo);
    run = await aRunning(b, repo);
    other = await aRunning(b, repo);
    landed = await aDone(b, repo, { merged: true });
    done = await aDone(b, repo);
    called = await aRunning(b, repo);
    assert.equal((await typed(t, 'cancel', called.id)).error, undefined);
    already = await aRunning(b, repo);
    assert.equal((await typed(t, 'hold', already.id, '--until', target.id)).error, undefined);
    worded = await aRunning(b, repo);
    assert.equal((await typed(t, 'hold', worded.id, '--until', target.id, '--why', "it's blocked", '--by', 'operator')).error, undefined);
    folder = await stage.runPlaced(
      startRun({
        brief: 'in a folder',
        repo: fs.mkdtempSync(path.join(ROOT, 'plain-')),
        workflowDir: folderOf('folder-', { 'implement.md': '---\nkind: step\nplace: folder\n---\ndo it\n' }),
      }),
    );
    before = holdText(already.id) ?? '';
    held = [...heldBefore, already.id, worded.id].sort();
    assert.deepEqual(holdFiles(), held, 'the two runs held on purpose are the hold files this story adds');
    id = run.id;
    u = ['hold', id, '--until', target.id];
    return t.end;
  });
  const holdFiles = () =>
    runIds(ROOT)
      .filter((held) => markerText(ROOT, held, 'hold') !== undefined)
      .sort();
  const rows: Array<[string, () => [argv: string[], tag: string, reason: string | undefined, field?: string]]> = [
    ['both', () => [['hold', 'r-x', '--until', 'a', '--off'], 'Invalid', undefined]],
    ['a flag it does not take', () => [['hold', 'r-x', '--after', 'a'], 'Invalid', 'FieldValueNotSupported']],
    ['--until with no run', () => [['hold', 'r-x', '--until'], 'Invalid', 'FieldValueInvalid']],
    ['--until followed by a flag', () => [['hold', 'r-x', '--until', '--off'], 'Invalid', 'FieldValueInvalid']],
    ['no run first', () => [['hold', '--until', 'a'], 'Invalid', 'FieldValueInvalid']],
    ['a run id that climbs out of the store', () => [['hold', '../x', '--until', 'a'], 'Invalid', 'FieldValueInvalid', 'name']],
    ['--until an id that climbs out', () => [['hold', 'r-x', '--until', '../a'], 'Invalid', 'FieldValueInvalid', 'payload.until']],
    ["--until a run's file", () => [['hold', 'r-x', '--until', 'a-1.json'], 'Invalid', 'FieldValueInvalid', 'payload.until']],
    ["a run's file held", () => [['hold', 'r-x.hold', '--until', 'a-1'], 'Invalid', 'FieldValueInvalid', 'name']],
    ['no such run, held', () => [['hold', 'r-nope', '--until', 'a'], 'NotFound', undefined]],
    ['no such run, lifted', () => [['hold', 'r-nope', '--off'], 'NotFound', undefined]],
    ['no such run, --until=', () => [['hold', 'r-nope', '--until=a'], 'NotFound', undefined]],
    ['--until a run the store has not', () => [['hold', id, '--until', 'r-nope'], 'Conflict', 'FieldValueInvalid', 'payload.until']],
    ['--until the run itself', () => [['hold', id, '--until', id], 'Conflict', 'FieldValueInvalid', 'payload.until']],
    [
      '--until one named twice',
      () => [['hold', id, '--until', other.id, '--until', other.id], 'Conflict', 'FieldValueInvalid', 'payload.until'],
    ],
    ['--until one already landed', () => [['hold', id, '--until', landed.id], 'Conflict', 'FieldValueInvalid', 'payload.until']],
    ['--until one cancelled', () => [['hold', id, '--until', called.id], 'Conflict', 'FieldValueInvalid', 'payload.until']],
    ['--off of a run nobody holds', () => [['hold', id, '--off'], 'Conflict', 'NotHeld']],
    [
      'a run already held, with no words: the fix puts it back as it was',
      () => [['hold', already.id, '--until', target.id], 'Conflict', 'RunHeld'],
    ],
    ['a run cancelled', () => [['hold', called.id, '--until', target.id], 'Conflict', 'RunCancelled']],
    ['a run cancelled, held naming no run', () => [['hold', called.id], 'Conflict', 'RunCancelled']],
    ['a run succeeded, held naming no run', () => [['hold', done.id], 'Conflict', 'RunSucceeded']],
    ['a run already held, held again naming no run', () => [['hold', already.id], 'Conflict', 'RunHeld']],
    ['a run succeeded', () => [['hold', done.id, '--until', target.id], 'Conflict', 'RunSucceeded']],
    [
      'a run held with words: the fix that puts them back, quoted for a shell',
      () => [['hold', worded.id, '--until', target.id], 'Conflict', 'RunHeld'],
    ],
    ['--why with no value', () => [[...u, '--why'], 'Invalid', 'FieldValueInvalid']],
    ['--why followed by a flag', () => [[...u, '--why', '--by', 'x'], 'Invalid', 'FieldValueInvalid']],
    ['--by with no value', () => [[...u, '--by'], 'Invalid', 'FieldValueInvalid']],
    ['--why twice', () => [[...u, '--why', 'a', '--why', 'b'], 'Invalid', 'FieldValueInvalid']],
    ['--by twice', () => [[...u, '--by', 'a', '--by=b'], 'Invalid', 'FieldValueInvalid']],
    ['--why with --off', () => [['hold', id, '--off', '--why', 'w'], 'Invalid', undefined]],
    ['--by with --off', () => [['hold', id, '--by', 'x', '--off'], 'Invalid', undefined]],
    ['--why blank', () => [[...u, '--why', ' \n '], 'Invalid', undefined]],
    ['--by blank', () => [[...u, '--by='], 'Invalid', undefined]],
    ['--why over its cap', () => [[...u, '--why', 'w'.repeat(WHY_CAP + 1)], 'Invalid', undefined]],
    ['--by over its cap', () => [[...u, '--by', 'b'.repeat(BY_CAP + 1)], 'Invalid', undefined]],
  ];
  for (const [what, later] of rows) {
    test(what, async (t) => {
      const [argv, tag, reason, field] = later();
      const { error } = await typed(t, ...argv);
      assert.ok(error, `nemia ${argv.join(' ')} was not refused`);
      refusedFor(tag, reason, { field })(error);
    });
  }
  test('nothing written: no hold on a run refused, and the first hold stands as it was', () => {
    assert.deepEqual(holdFiles(), held, 'no hold record but those held on purpose');
    assert.equal(holdText(already.id) ?? '', before);
  });
  test('allowed: what is left holds — the one run that may still succeed, and words at their caps', async () => {
    assert.equal((await typed(outer, 'hold', folder.id, '--until', other.id)).error, undefined, 'a folder run is held until a run too');
    assert.equal((await typed(outer, 'hold', id, '--until', other.id)).error, undefined);
    assert.deepEqual(runRecord(ROOT, id).hold?.until, [other.id]);
    const capped = await aRunning(b, repo);
    const at = ['hold', capped.id, '--until', target.id, '--why', 'w'.repeat(WHY_CAP), '--by', 'b'.repeat(BY_CAP)];
    assert.equal((await typed(outer, ...at)).error, undefined, 'at the caps, held');
  });
});

test('REFUSED at shipped defaults: a hold that closes a circle — on a run started --after this one, and on a run that already holds on it, however far round', async (t) => {
  const b = stage.board();
  const repo = aRepo();
  const a = await aRunning(b, repo);
  const child = await aStarted(repo, 'after a', oneStep(), { after: [a.id] });
  const refused = async (argv: string[]) => {
    const { error } = await typed(t, ...argv);
    assert.ok(error, `nemia ${argv.join(' ')} was not refused`);
    refusedFor('Conflict', 'FieldValueInvalid', { field: 'payload.until' })(error);
  };
  await refused(['hold', a.id, '--until', child.id]);
  const c = await aRunning(b, repo);
  const d = await aRunning(b, repo);
  assert.equal((await typed(t, 'hold', c.id, '--until', d.id)).error, undefined);
  assert.equal((await typed(t, 'hold', d.id, '--until', a.id)).error, undefined);
  await refused(['hold', a.id, '--until', c.id]);
  assert.ok(!(holdText(a.id) !== undefined));
  const others = [runRecord(ROOT, d.id), runRecord(ROOT, c.id), runRecord(ROOT, child.id)];
  assert.equal(
    holdRefusal(
      runRecord(ROOT, a.id),
      [c.id],
      () => ({ record: runRecord(ROOT, c.id), standing: { kind: 'waiting', on: 'running' } as const }),
      others,
    )?.cause,
    'FieldValueInvalid',
  );
});

test('a hold a pass reads while it files its checks stops the rest of that pass, though it is lifted the instant after: the other check and the ready step are filed on the next pass', async () => {
  const b = stage.board();
  const repo = aRepo();
  const other = await aRunning(b, repo);
  const run = await aStarted(repo, 'two checks and a step after', twoChecks());
  await tick(b, run.id);
  const id = run.id;
  assert.deepEqual(
    [`${id}-a`, `${id}-b`, `${id}-d`].filter((task) => b.filings.includes(task)),
    [`${id}-a`, `${id}-b`, `${id}-d`],
    `the first pass files the roots: ${b.filings.join(', ')}`,
  );
  assert.ok(!b.filings.includes(`${id}-c`), 'c waits on d');
  for (const step of ['a', 'b', 'd']) b.settle(`${id}-${step}`, 'succeeded', SIGNED);

  const file = b.e.file.bind(b.e);
  let held = false;
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- a hold put as the check is filed: a race
  vi.spyOn(b.e, 'file').mockImplementation((spec: Parameters<Engine['file']>[0]) => {
    if (!held && spec.id?.endsWith('-check')) {
      held = true;
      plantMarker(ROOT, id, 'hold', JSON.stringify({ at: 'by hand', until: [other.id] }));
    }
    return file(spec);
  });
  let lifted = false;
  await stage.runWith(
    b.e,
    Effect.gen(function* () {
      const real = yield* RunDoor;
      const liftOnRead = (...args: Parameters<typeof real.runs.calledOff>) =>
        Effect.tap(
          real.runs.calledOff(...args),
          Effect.sync(() => {
            if (!lifted && holdText(id) !== undefined) {
              lifted = true;
              dropMarker(ROOT, id, 'hold');
            }
          }),
        );
      const door = { ...real, runs: { ...real.runs, calledOff: liftOnRead } };
      return yield* advanceRun(runRecord(ROOT, id)).pipe(Effect.provideService(RunDoor, door));
    }),
  );
  vi.restoreAllMocks();

  const checks = [`${id}-a-check`, `${id}-b-check`];
  assert.ok(held && lifted, 'the pass filed a check, then read the hold, which was lifted as it was read');
  assert.equal(checks.filter((task) => b.filings.includes(task)).length, 1, `one check filed, and not the other: ${b.filings.join(', ')}`);
  assert.ok(holdText(id) === undefined && runRecord(ROOT, id).hold === undefined, 'nothing holds the run once the pass has read the hold');
  assert.ok(
    !b.filings.includes(`${id}-c`),
    'the ready step c is not filed: the pass read the hold in its checks, and its refusal holds for every phase after, though the store reads clear',
  );
  await tick(b, id);
  assert.deepEqual(
    [...checks, `${id}-c`].filter((task) => b.filings.includes(task)),
    [...checks, `${id}-c`],
    'the next pass files the other check and c: the refusal lasted one pass',
  );
});

test('REFUSED at shipped defaults: a hold put again while the tick or --off lifts one is left standing, and a hold put first by another wins whole', async () => {
  const b = stage.board();
  const repo = aRepo();
  const target = await aRunning(b, repo);
  const other = await aRunning(b, repo);

  const run = await aStarted(repo, 'held twice');
  await stage.runWith(b.e, hold(run.id, [target.id]));
  const stale = runRecord(ROOT, run.id);
  await stage.runWith(b.e, unhold(run.id));
  await stage.runWith(b.e, hold(run.id, [other.id]));
  const second = holdText(run.id) ?? '';
  assert.notEqual(JSON.parse(second).at, stale.hold!.at, 'two holds, told apart by when they were put');
  committed(runRecord(ROOT, target.id).steps.implement.workspace!, 'target.ts');
  b.settle(`${target.id}-implement`, 'succeeded', SIGNED);
  await tick(b, target.id);
  mergedByHand(repo, runRecord(ROOT, target.id).steps.implement.branch!);
  const pass = await tick(b, stale);
  assert.ok(
    !pass.notes.some((n) => n.startsWith('the hold is lifted')),
    `the tick read hold A, and a person lifted it and put hold B before the tick's lift: B names what the tick never read\n${pass.notes.join('\n')}`,
  );
  assert.equal(holdText(run.id) ?? '', second, 'hold B stands as it was put');
  assert.ok(!b.filings.includes(`${run.id}-implement`), 'and nothing is filed under it');

  const put = { at: '2099-01-01T00:00:00.000Z', until: [other.id] };
  const changedAsRead = Effect.gen(function* () {
    const real = yield* RunDoor;
    const readThenChanged = (...args: Parameters<typeof real.runs.read>) =>
      Effect.tap(
        real.runs.read(...args),
        Effect.sync(() => plantMarker(ROOT, run.id, 'hold', JSON.stringify(put))),
      );
    const door = { ...real, runs: { ...real.runs, read: readThenChanged } };
    return yield* unhold(run.id).pipe(Effect.provideService(RunDoor, door));
  });
  await assert.rejects(stage.runWith(b.e, changedAsRead), refusedFor('Conflict', 'Raced', { kind: 'Run', name: run.id }));
  assert.deepEqual(
    JSON.parse(holdText(run.id) ?? ''),
    put,
    '--off read hold B, and another hold was put in the moment before the removal: --off is refused, and that hold stands',
  );

  const race = await aRunning(b, repo);
  const first = { at: '2099-01-02T00:00:00.000Z', until: [other.id] };
  const putFirstByAnother = Effect.gen(function* () {
    const real = yield* RunDoor;
    const putAfterAnother = (...args: Parameters<typeof real.holds.put>) =>
      Effect.suspend(() => {
        if (holdText(race.id) === undefined) plantMarker(ROOT, race.id, 'hold', JSON.stringify(first));
        return real.holds.put(...args);
      });
    const door = { ...real, holds: { ...real.holds, put: putAfterAnother } };
    return yield* hold(race.id, [other.id]).pipe(Effect.provideService(RunDoor, door));
  });
  await assert.rejects(stage.runWith(b.e, putFirstByAnother), refusedFor('Conflict', 'RunHeld', { kind: 'Run', name: race.id }));
  assert.deepEqual(
    JSON.parse(holdText(race.id) ?? ''),
    first,
    "the first hold, whole: when two people hold one run at once, the second's exclusive write finds the first's file, is refused as " +
      'already held, and writes nothing',
  );
});

/** A loop run on `b` whose review asked for another round on the last one its `rounds:` allows. */
async function outOfRounds(b: Board, repo = aRepo()) {
  const loop = await aStarted(repo, 'a loop', looping());
  await tick(b, loop.id);
  b.settle(`${loop.id}-implement`, 'succeeded', SIGNED);
  await tick(b, loop.id);
  b.settle(`${loop.id}-review`, 'succeeded', { ...SIGNED, again: true });
  await tick(b, loop.id);
  b.settle(runRecord(ROOT, loop.id).steps.implement.taskId!, 'succeeded', SIGNED);
  await tick(b, loop.id);
  b.settle(runRecord(ROOT, loop.id).steps.review.taskId!, 'succeeded', { ...SIGNED, again: true });
  await tick(b, loop.id);
  return loop;
}

/**
 * What a decision says of each step that a person reads beside it: its closeout's summary and output, what its session used, and how many
 * tries it has on the clock.
 */
const stepsSaid = (decided: Awaited<ReturnType<typeof decidedOn>>, d: { used: Record<string, { used: string; cost: string }> }) =>
  Object.fromEntries(
    ['implement', 'review'].map((name) => {
      const c = decided.closeouts[name];
      const said = c && !('error' in c) ? [c.summary, c.output ?? {}] : c;
      return [name, [said, d.used[name]?.used, d.used[name]?.cost, decided.timeline.steps[name]?.length]];
    }),
  );

test('the whole decision of a loop out of rounds, once a pass has read where its branch stands, and of the round a person asks for', async () => {
  const b = stage.board();
  const loop = await outOfRounds(b);
  await aPass(b.e);
  const repo = runRecord(ROOT, loop.id).repo!;
  const read = await decisionOn(stage, loop.id);
  const decided = read.decided!;
  const d = read.decision;
  assert.ok('touched' in d && decided.decision.kind === 'awaiting', JSON.stringify(d));
  assert.deepEqual([decided.decision.unverified, decided.decision.exhausted], [['implement'], ['review']]);
  assert.deepEqual(offeredBy(read).slice(0, 2), [
    `nemia retry ${loop.id} review --round`,
    `nemia approve ${loop.id} review --message '<reason>'`,
  ]);
  assert.deepEqual(
    d.touched.map((x) => [x.branch, 'error' in x.radius ? x.radius.error : x.radius.changes]),
    [[`wf/${loop.id}/run`, []]],
    'the branch changed no file against the base',
  );
  assert.deepEqual([d.lesson.state, d.sensitive.map((x) => x.files)], ['nothing', [[]]]);
  assert.deepEqual(stepsSaid(decided, d), {
    implement: [['did it', {}], 'not measured', 'not measured', 1],
    review: [['did it', { again: true }], 'not measured', 'not measured', 1],
  });
  assert.equal(d.cost, 'run not measured');
  assert.deepEqual(
    d.standings.map((x) => [x.where, x.said]),
    [['on', `wf/${loop.id}/run is on main`]],
  );
  assert.deepEqual(
    d.commands.filter((x) => x.label === 'merge it' || x.label === 'drop it').map((x) => x.command),
    [`git -C ${repo} merge --no-ff wf/${loop.id}/run`, `git -C ${repo} branch -D wf/${loop.id}/run`],
  );
  await stage.runWith(b.e, roundRun(loop.id, 'review'));
  const asked = await decisionOn(stage, loop.id);
  assert.deepEqual(asked.decision, { running: true });
  assert.deepEqual(asked.decided?.decision, { kind: 'running', waiting: ['review'] });
  const steps = asked.decided?.steps ?? [];
  assert.deepEqual(
    asked.decided?.rounding.map((r) => `${r.step}: ${roundDueNote(steps, r)}`),
    ['review: round 2 asked (nemia retry --round) — the next tick files implement'],
  );
});

test('the whole decision of a loop a person accepted as it stands, once a pass has read where its branch stands', async () => {
  const b = stage.board();
  const loop = await outOfRounds(b);
  committed(runRecord(ROOT, loop.id).steps.implement.workspace!, 'loop.ts');
  await stage.runWith(b.e, acceptRun(loop.id, 'review', 'as it stands'));
  const [accepted] = askNames(ROOT, loop.id).filter((f) => f.startsWith('accept-review-'));
  plantAsk(
    ROOT,
    loop.id,
    accepted,
    JSON.stringify({ ...JSON.parse(askText(ROOT, loop.id, accepted) ?? ''), at: '2026-09-17T08:00:00.000Z' }),
  );
  await tick(b, loop.id);
  await aPass(b.e);
  const repo = runRecord(ROOT, loop.id).repo!;
  const read = await decisionOn(stage, loop.id);
  const decided = read.decided!;
  const d = read.decision;
  assert.ok('touched' in d && decided.decision.kind === 'awaiting', JSON.stringify(d));
  assert.deepEqual([decided.decision.unverified, decided.decision.exhausted], [['implement', 'review'], []]);
  assert.deepEqual(
    d.touched.map((x) => [
      x.branch,
      'error' in x.radius ? x.radius.error : x.radius.groups.map((g) => [g.name, g.files, g.added, g.removed]),
    ]),
    [[`wf/${loop.id}/run`, [['(root)', 1, 1, 0]]]],
  );
  assert.deepEqual([d.lesson.state, d.sensitive.map((x) => x.files)], ['nothing', [[]]]);
  assert.deepEqual(decided.accepted, { review: 'accepted as it stands 08:00Z, its findings open — "as it stands"' });
  assert.deepEqual(stepsSaid(decided, d), {
    implement: [['did it', {}], 'not measured', 'not measured', 1],
    review: [['did it', { again: true }], 'not measured', 'not measured', 1],
  });
  assert.equal(d.cost, 'run not measured');
  assert.deepEqual(
    read.results.map((r) => [r.branch, 'error' in r.radius ? r.radius.error : countsLine(r.radius)]),
    [[`wf/${loop.id}/run`, '1 file: +1 −0']],
  );
  assert.deepEqual(
    d.standings.map((x) => [x.where, x.said]),
    [['ahead', `wf/${loop.id}/run is ahead of main by 1 commit`]],
  );
  assert.deepEqual(
    d.commands.filter((x) => x.label === 'merge it' || x.label === 'drop it').map((x) => x.command),
    [`git -C ${repo} merge --no-ff wf/${loop.id}/run`, `git -C ${repo} branch -D wf/${loop.id}/run`],
  );
});

describe("a hold's file written by hand is read as it is: a why or a by that is no words is left out, and a long why is one line within its cap", () => {
  let run!: import('../src/start/start.verb.ts').StartedRun;
  beforeAll(async () => {
    run = await aStarted(aRepo(), 'held by hand');
  });
  for (const bad of [7, null, '', ' \n\t ', ['x'], { a: 1 }]) {
    test(`why and by of ${JSON.stringify(bad)} read as none`, () => {
      plantMarker(ROOT, run.id, 'hold', JSON.stringify({ at: 't', until: ['a-1'], why: bad, by: bad }));
      const read = runRecord(ROOT, run.id).hold!;
      assert.ok(!('why' in read) && !('by' in read), JSON.stringify(read));
      assert.equal(holdWord([{ run: 'a-1' }], read), 'held until a-1 succeeds');
    });
  }
  test('a long why and by read as one line, each within its cap', () => {
    const long = `${'many words\n'.repeat(30)}end`;
    plantMarker(ROOT, run.id, 'hold', JSON.stringify({ at: 't', until: ['a-1'], why: long, by: `  op\nerator ${'x'.repeat(100)}` }));
    const read = runRecord(ROOT, run.id).hold!;
    assert.ok(read.why!.length <= WHY_CAP && read.why!.endsWith('…') && !/\s\s|\n/.test(read.why!), read.why);
    assert.ok(read.by!.length <= BY_CAP && read.by!.startsWith('op erator x') && read.by!.endsWith('…'), read.by);
  });
  test('a file with no why and no by, as older code wrote it', () => {
    plantMarker(ROOT, run.id, 'hold', JSON.stringify({ at: 't', until: ['a-1'] }));
    assert.deepEqual(runRecord(ROOT, run.id).hold, { at: 't', until: ['a-1'] });
    dropMarker(ROOT, run.id, 'hold');
  });
});

/**
 * `nemia hold`'s and `--off`'s programs say in their type what they need and what they refuse. Nothing calls this: the typecheck reads
 * its lines, and an `@ts-expect-error` over code that stops erring is the failure.
 */
function _holdProgramTypes() {
  void (hold('x', []) satisfies EffectOf<Holding, Refusal, EngineService | PlaceService | StoreRoot>);
  // @ts-expect-error -- a refusal is its failure, so it is not an Effect that cannot fail
  void (hold('x', []) satisfies EffectOf<Holding, never, EngineService>);
  void (unhold('x') satisfies EffectOf<Holding, Refusal>);
  // @ts-expect-error -- a refusal is its failure, so it is not an Effect that cannot fail
  void (unhold('x') satisfies EffectOf<Holding>);
  // @ts-expect-error -- hold requires EngineService, and runPromise takes no requirement
  void Effect.runPromise(hold('x', []));
}

test("REFUSED as a typed failure: each refusal of `hold` and `unhold` is its program's failure, recovered by its tag in the words `runWith` rejects with", async (t) => {
  const b = stage.board();
  const repo = aRepo();
  const target = await aRunning(b, repo);
  const called = await aRunning(b, repo);
  assert.equal((await typed(t, 'cancel', called.id)).error, undefined);
  const already = await aRunning(b, repo);
  await stage.runWith(b.e, hold(already.id, [target.id]));
  const free = await aRunning(b, repo);
  const recovered = (program: EffectOf<Holding, Refusal, EngineService | PlaceService | StoreRoot>, tag: Refusal['_tag']) =>
    stage.runWith(
      b.e,
      program.pipe(
        Effect.map(() => 'answered'),
        Effect.catchTag(tag, (r) => Effect.succeed(codesOf(r))),
      ),
    );
  const refusals: Array<[string, () => EffectOf<Holding, Refusal, EngineService | PlaceService | StoreRoot>, Refusal['_tag']]> = [
    ['hold of no id', () => hold('Not An Id', [target.id]), 'Invalid'],
    ['hold --until no id', () => hold(free.id, ['Not An Id']), 'Invalid'],
    ['hold of a run not there', () => hold('r-nope', [target.id]), 'NotFound'],
    ['hold of a cancelled run', () => hold(called.id, [target.id]), 'Conflict'],
    ['hold of a run already held', () => hold(already.id, [target.id]), 'Conflict'],
    ['--off of no id', () => unhold('Not An Id'), 'Invalid'],
    ['--off of a run not there', () => unhold('r-nope'), 'NotFound'],
    ['--off of a run nobody holds', () => unhold(free.id), 'Conflict'],
  ];
  const before = holdText(already.id) ?? '';
  for (const [what, program, tag] of refusals) {
    const err = await stage.runWith(b.e, program()).then(
      () => assert.fail(`${what}: refused`),
      (x: unknown) => x,
    );
    assert.ok(err instanceof Error && (err as Refusal)._tag === tag, `${what}: a ${tag}, not ${String(err)}`);
    assert.deepEqual(await recovered(program(), tag), codesOf(err), what);
  }
  for (const r of [called, free]) assert.ok(!(holdText(r.id) !== undefined), `no hold written on ${r.id}`);
  assert.equal(holdText(already.id) ?? '', before, 'the first hold stands as it was');
});

test('a defect is no refusal: `hold` and `unhold` die of what the engine or the filesystem throws, which no `Effect.catch` recovers, and `runWith` rejects with it as it was thrown', async () => {
  const b = stage.board();
  const repo = aRepo();
  const target = await aRunning(b, repo);
  const run = await aRunning(b, repo);
  const caught = <A, R>(program: EffectOf<A, Refusal, R>) => program.pipe(Effect.catch(() => Effect.succeed('caught')));

  const boom = new Error('journal');
  const broken = { ...b.e, view: () => Effect.die(boom) };
  await assert.rejects(stage.runWith(broken, caught(hold(run.id, [target.id]))), (err) => err === boom);
  await assert.rejects(stage.runWith(broken, hold(run.id, [target.id])), (err) => err === boom);
  assert.ok(!(holdText(run.id) !== undefined), 'no hold written');

  await stage.runWith(b.e, hold(run.id, [target.id]));
  const denied = Object.assign(new Error(`EACCES: permission denied, removing the hold of '${run.id}'`), { code: 'EACCES' });
  const refusedLift = <A, E, R>(program: EffectOf<A, E, R>) =>
    Effect.gen(function* () {
      const real = yield* RunDoor;
      const door = { ...real, holds: { ...real.holds, lift: () => Effect.die(denied) } };
      return yield* program.pipe(Effect.provideService(RunDoor, door as never));
    });
  await assert.rejects(Effect.runPromise(storeGiven(ROOT, ENV)(refusedLift(caught(unhold(run.id))))), (err) => err === denied);
  await assert.rejects(stage.runWith(b.e, refusedLift(unhold(run.id))), (err) => err === denied);
  assert.ok(holdText(run.id) !== undefined, 'the hold stands');
});
