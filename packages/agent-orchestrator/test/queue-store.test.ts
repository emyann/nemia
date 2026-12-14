/**
 * The queue on disk: the cap on runs in flight (`WF_MAX_RUNS`), and inbox cards that start themselves (`nemia inbox queue`), judged by the
 * tick over every run and card in a store of its own — told as a person's stories on `story(t)` and the stage (`staged`): a cap of two
 * runs, a run's momentum, a card that becomes a run at a cap of one, and the queue's failures; and as tables, what the daemon's ceilings
 * refuse and what `nemia inbox queue` refuses. Kept focused: a card started by hand, kept, never started again, a record that does not read
 * as a run, and a try file the tick reads only as it writes it.
 *
 * What the cap decides is pure, and lives in `src/cap/cap.test.ts`; what a card and the queue's order are, in `src/inbox/inbox.test.ts`;
 * a queued card whose start fails in git's words, in `queue-store.boundary.test.ts`. A file of its own, since `tick` reads every run
 * under `WF_ROOT`: each story starts on an empty store and leaves none in flight. The store is the file's own, at `ROOT`, given
 * as `ENV`; `WF_MAX_RUNS` is read off it on every pass. `WF_VERIFY_REST=1` judges in full every run a pass answers from its memo of
 * runs at rest, and a difference throws (`verifyRest` in tick.verb.ts). The stage's engine keeps no pass of its own: `ticking` hands it
 * one that reports nothing, so a pass reads each task off the stand-in as a person settled it.
 */
import {
  cardNames,
  cardText,
  dropRun,
  emptyCards,
  emptyRuns,
  listRuns,
  plantCard,
  plantRun,
  runIds,
  runRecord,
  runText,
  dropCard,
  rowDoc,
  rowNames,
} from '../testing.ts';
import { clearFactories } from '../testing.ts';
import { settingsOf } from '../src/config/config.store.ts';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { ASKED_PRIORITY } from '../src/status/status.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import type { Engine } from '../src/runtime-client.ts';
import type { Run } from '../src/run.ts';
import { inboxLines, queueLine } from '../src/inbox/inbox.ts';
import { cardsListed } from './cards-listed.ts';
import { INBOX_ADD, INBOX_RM, type InboxAddInput } from '../src/inbox/commands.verb.ts';
import { handled, typed } from './typed.ts';
import { scratch } from 'test-kit/scratch';
import { TEAM } from './team.ts';
import { decidedOn, decisionOn } from './screens.ts';
import { runLines } from '../src/object/lines.verb.ts';
import { names } from './assessed.ts';
import type { StoreRoot as StoreRootNeeded } from '../src/config/root.store.ts';
import {
  advanceRun,
  cancelRun,
  decideRun,
  retryRun,
  runSlots,
  startRun,
  startFromInbox,
  tickRun,
  runWith as runEngine,
  StoreRoot,
  checkoutPromiseLine,
  runningRelease,
  addToInbox as addToInboxVerb,
  readInbox as readInboxVerb,
} from '../src/runner.ts';
import { addFactoryAt, attachWorkflowAt } from '../testing.ts';
import { listedRow, stepRow, told } from './typed.ts';
import { shownStatus, type RunsListed } from '../src/list/list.ts';
import { CardDoor, type CardDoorShape } from '../src/cards/cards.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { passParents } from '../src/views/views.verb.ts';
import { story, staged } from './story.ts';

const ROOT = scratch('wf-queue-');
const RUNS = path.join(ROOT, 'runs');
const INBOX = path.join(ROOT, 'inbox');

/** The file's store and settings; a story sets the cap and the ceilings on it, as a person's shell would. */
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_VERIFY_REST: '1',
  WF_MAX_RUNS: undefined,
  WF_MAX_CONCURRENT: undefined,
  WF_KEPT_TURNS: undefined,
};
/** An inbox verb run at this test's store root, as `nemia` gives it one: its answer, or its refusal thrown. */
const atRoot = <A, E>(program: Effect.Effect<A, E, StoreRootNeeded>) =>
  Effect.runSync(Effect.provideService(program, StoreRoot, ROOT)) satisfies A;
/** `nemia inbox add` through its verb: what it answers, how it names the card (`where`), and the card's file a start names in the inbox. */
const addToInbox = (opts: Parameters<typeof addToInboxVerb>[0]) => {
  const answer = atRoot(addToInboxVerb(opts));
  return { ...answer, where: answer.file, file: path.join(INBOX, `${answer.card.name}.md`) };
};

/** The text of the card a path in the inbox names, as the store holds it, or empty where it holds none. */
const cardAt = (file: string) => cardText(ROOT, path.basename(file, '.md')) ?? '';

/** When the card `name` was filed, as its record says. */
const filedAtOf = (name: string) => (JSON.parse(rowDoc(ROOT, 'cards', name) ?? '{}') as { filedAt?: string }).filedAt;

/** Whether the store holds the card a path in the inbox names. */
const held = (file: string) => cardText(ROOT, path.basename(file, '.md')) !== null;
const readInbox = () => atRoot(readInboxVerb());
const stage = staged({ runWith: runEngine, main: told, engineOf, env: ENV });
const { runWith, runPlaced } = stage;

/** A store verb typed, run on its entry's handler as the api calls it (`typed`), over `e` (the stage's engine when none is named). */
const verb = (argv: readonly string[], e?: Engine) => typed(argv, e ?? stage.board().e, undefined, stage.place().place, ENV);

/** What `nemia inbox queue`'s handler answers: what it did, the card's place among how many, and its factory's one repository. */
type Queued = { was: string; queued: string | null; place: number | null; of: number | null; factoryRepo: string | null };

/** `nemia inbox queue <argv>` on its entry's handler (`verb`): what it did. */
const queuedBy = async (...argv: string[]) => (await verb(['inbox', 'queue', ...argv])) as Queued;

/** `nemia inbox add` as the api calls its handler: the idea's text, a file read where it is typed, and the card's keys. */
const added = (input: InboxAddInput) => handled(INBOX_ADD, input, { e: stage.board().e, place: stage.place().place, env: ENV });

/** The lines `nemia get cards` makes of its cards (`inboxLines`), read through the package's judgement (`cardsListed`). */
const listedLines = async () => {
  const { cards, defaultStarts } = await handled({ handler: () => cardsListed([]) }, undefined, {
    e: stage.board().e,
    place: stage.place().place,
    env: ENV,
  });
  return inboxLines(cards, defaultStarts);
};

/** Run `id`'s decision on this file's stage, as the api serves it (`decisionOn`). */
const decisionNow = async (id: string) => (await decisionOn(stage, id)).decision;
/** The runs waited on as a read with no standing reads them: none of their branches asked. */
const noParents = () => passParents();

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/** What the engine's own pass answers here: nothing admitted, nothing started, no view — every task is read off the stand-in. */
const QUIET = { tasks: 0, actions: [], running: {}, views: [] };

/** The stage's engine with a pass of its own that does nothing, and no tally: what a whole-store pass asks of the engine first. */
const ticking = () => {
  const b = stage.board();
  Object.assign(b.e, { tick: () => Effect.succeed(QUIET), tallied: undefined });
  return b;
};

/** An engine of its own whose pass dies of `stop`: a daemon stopped there, or proof that a refusal came before the engine was asked. */
const stoppedBy = (stop: Error) => {
  const own = testEngine();
  const e = engineOf(own.layer);
  Object.assign(e, { tick: () => Effect.die(stop), tallied: undefined });
  return { e, own };
};

/** Refused as `tag`, exit 2, its words naming each of `facts`. */
const refusedAs =
  (tag: 'NotFound' | 'Conflict' | 'Invalid', ...facts: string[]) =>
  (err: Error & { exitCode?: number; _tag?: string }) => {
    assert.deepEqual([err._tag, err.exitCode], [tag, 2], err.message);
    names(err.message, ...facts);
    return true;
  };

/**
 * A store with no runs, no cards, no tries of the queue and no ceilings of a last pass in it, and the cap as given: `undefined` unsets it.
 */
const emptyStore = (cap: string | undefined) => {
  for (const dir of [RUNS, INBOX, path.join(ROOT, 'queue'), path.join(ROOT, 'tick.json')]) fs.rmSync(dir, { recursive: true, force: true });
  emptyRuns(ROOT);
  emptyCards(ROOT);
  fs.mkdirSync(RUNS, { recursive: true });
  ENV.WF_MAX_RUNS = cap;
};

/** A repository with one commit, so a start has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

/** A workflow of one step, `implement`. */
const oneStep = (() => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
  return dir;
})();

/** A folder of steps written from their frontmatter and a one-line body. */
const folderOf = (steps: Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  for (const [name, front] of Object.entries(steps)) {
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(dir, `${name}.md`), `---\nkind: step\nplace: git\n${front}\n---\n${name} it\n`);
  }
  return dir;
};

/**
 * `nemia start`, for real, of a one-step run over a repository of its own unless given one — created at `createdAt`, written over the
 * record as the test's to say.
 */
const started = async (brief: string, createdAt: string, opts: { isolate?: boolean; after?: string[]; repo?: string } = {}) => {
  const run = await runPlaced(
    startRun({
      brief,
      repo: opts.repo ?? aRepo(),
      workflowDir: oneStep,
      isolate: opts.isolate ?? false,
      ...(opts.after ? { after: opts.after } : {}),
    }),
  );
  plantRun(ROOT, run.id, JSON.stringify({ ...JSON.parse(runText(ROOT, run.id) ?? ''), createdAt }, null, 2));
  return runRecord(ROOT, run.id);
};
const at = (minute: number) => `2026-09-16T09:${String(minute).padStart(2, '0')}:00.000Z`;
const runsWritten = () => runIds(ROOT).length;

/** What `nemia argv` printed, line by line, over `e` (the stage's engine when none is named). */
const printedBy = async (t: TestContext, argv: string[], e?: Engine) => {
  const printed: string[] = [];
  const log = vi.spyOn(console, 'log');
  try {
    await stage.main(argv, e);
  } finally {
    printed.push(...log.mock.calls.flatMap((args) => [args.join(' ')]));
    log.mockRestore();
  }
  return printed.join('\n').split('\n');
};

/** What `nemia get runs argv…` answers (`RunsListed`), over the stage's engine. */
const listedBy = async (...argv: string[]) => (await stage.main(['ls', ...argv])) as RunsListed;

/** Each step `nemia get runs` answers waiting for a run slot, as its run, its name and its word, in the order the listing answers them. */
const slotHeld = (listed: RunsListed) =>
  listed.runs.flatMap(({ run, listed: l }) =>
    'said' in l
      ? []
      : l.steps
          .filter((st) => shownStatus(st).includes('waiting for a run slot'))
          .map((st) => [run.id, st.name, shownStatus(st)] satisfies [string, string, string]),
  ) satisfies Array<[run: string, step: string, word: string]>;

/** A repository with one commit and a one-step workflow under its workflows/ for each name. */
const aRepoWith = (...workflows: string[]) => {
  const repo = aRepo();
  for (const name of workflows) {
    fs.mkdirSync(path.join(repo, 'workflows', name), { recursive: true });
    fs.writeFileSync(path.join(repo, 'workflows', name, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(repo, 'workflows', name, 'implement.md'), `---\nkind: step\nplace: git\n---\nimplement it, on ${name}\n`);
  }
  return repo;
};

/** A card written by hand, under a name of the test's: its keys as given, then its body. */
const aCard = (name: string, keys: Record<string, string>, body: string) => {
  fs.mkdirSync(INBOX, { recursive: true });
  const file = path.join(INBOX, `${name}.md`);
  fs.writeFileSync(
    file,
    `---\n${Object.entries(keys)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n')}\n---\n${body}\n`,
  );
  return file;
};

const fromCard = (card: string) => listRuns(ROOT).filter((r) => r.from?.inbox === card);
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * The factory `solo`, filed afresh on one repository that holds the tests' team under `workflows/`, with `attached` attached to it: the
 * team's `dev` names its agents in its steps, so a start of it in `solo` hires no one.
 */
const aSoloFactory = (attached: readonly string[]) => {
  clearFactories(ROOT);
  const repo = aRepo();
  fs.cpSync(TEAM, path.join(repo, 'workflows'), { recursive: true });
  addFactoryAt(ROOT, { name: 'solo', volumes: [repo].map((r) => `${r}:rw`) });
  for (const workflow of attached) attachWorkflowAt(ROOT, { factory: 'solo', workflow });
  return repo;
};

/** Unfactored starts as shipped, for one test: the switch the tests' ambient sets is taken off, and put back after. */
const asShipped = (t: { onTestFinished: (f: () => void) => void }) => {
  const was = ENV.WF_DEFAULT_FACTORY_STARTS;
  ENV.WF_DEFAULT_FACTORY_STARTS = undefined;
  t.onTestFinished(() => {
    if (was !== undefined) ENV.WF_DEFAULT_FACTORY_STARTS = was;
  });
};

/** A watcher's workflow: its one step in the repository's own checkout, outside the cap on runs, bridged, on a window of its own. */
const WATCHER = folderOf({
  supervise: 'slot: none\nharness: claude\ncontext: 200k\nremote: true\npermissionMode: dontAsk',
});

describe('a cap of two runs: the rest wait for a slot, as `nemia tick`, `nemia get runs` and `nemia decide` say; the run created first takes a slot a finished or called-off run frees; a watcher and a run waiting on another are not counted; with no cap, nothing waits', () => {
  let b!: import('./story.ts').Board;
  let one!: Run;
  let two!: Run;
  let younger!: Run;
  let older!: Run;
  beforeAll(() => {
    const t = teardowns();
    emptyStore('2');
    t.onTestFinished(() => emptyStore(undefined));
    b = ticking();
    return t.end;
  });
  const s = story(test);
  const task = (r: Run) => `${r.id}-implement`;
  const HELD = 'waiting for a run slot (2 of 2 in flight)';
  const heldDecided = { running: true, held: { inFlight: 2, cap: 2 } };
  s.test(
    'at a cap of 2, two runs are filed and the others wait: `nemia tick`, `nemia get runs` and `nemia decide` say 2 of 2 in flight, and each record says when the cap first held it',
    async (c) => {
      one = await started('first', at(1));
      two = await started('second', at(2));
      younger = await started('b the younger', at(4));
      older = await started('c the older', at(3), { isolate: true });
      assert.ok(younger.id < older.id, 'by id the younger comes first; by when it was created, the older');

      const ticked = await printedBy(c, ['tick']);
      assert.deepEqual(b.filings, [task(one), task(two)]);
      for (const held of [younger, older]) assert.ok(ticked.includes(`${held.id}  running  ${HELD}`), ticked.join('\n'));
      assert.ok(ticked.includes(`   implement: ${HELD} — filed once a run in flight settles`), ticked.join('\n'));
      assert.ok(runRecord(ROOT, older.id).slotHeldAt, 'the pass that held it wrote when');
      assert.deepEqual(runRecord(ROOT, one.id).slotHeldAt, undefined, 'a run the cap never held has no time written');

      assert.deepEqual(
        slotHeld(await listedBy()).sort(([a], [b]) => a.localeCompare(b)),
        [
          [younger.id, 'implement', HELD],
          [older.id, 'implement', HELD],
        ],
        'the two the cap holds say so, and no other',
      );
      assert.equal(
        stepRow(listedRow(await listedBy(older.id), older.id), 'implement').message,
        HELD,
        'judged over the store for one run too',
      );
      assert.deepEqual(await decisionNow(older.id), heldDecided, 'held at the cap: 2 in flight of 2');
      assert.equal((await runWith(b.e, decideRun(one.id))).held, undefined);
    },
  );
  s.test('the next pass holds them again, files nothing, and writes nothing: the time stands, and the note is said once', async () => {
    const heldAt = runRecord(ROOT, older.id).slotHeldAt;
    const { runs: again } = await runWith(b.e, tickRun());
    assert.deepEqual([b.filings.length, runRecord(ROOT, older.id).slotHeldAt], [2, heldAt]);
    assert.deepEqual(again.find((a) => a.run.id === older.id)!.notes, []);
    assert.deepEqual(
      [
        again.find((a) => a.run.id === older.id)!.held,
        again
          .filter((a) => a.inFlight)
          .map((a) => a.run.id)
          .sort(),
      ],
      [{ inFlight: 2, cap: 2 }, [one.id, two.id].sort()],
    );
  });
  s.test(
    "`nemia get runs` and `nemia decide` judge by the cap the last pass ran with, not their own shell's: whatever WF_MAX_RUNS a shell sets",
    async () => {
      const seen = async () => ({
        listed: slotHeld(await listedBy()).map(([, step, word]) => [step, word]),
        decided: await decisionNow(older.id),
      });
      const held = {
        listed: [
          ['implement', HELD],
          ['implement', HELD],
        ],
        decided: heldDecided,
      };
      try {
        for (const shell of [undefined, '5', '1', 'two']) {
          ENV.WF_MAX_RUNS = shell;
          assert.deepEqual(await seen(), held, `a shell with WF_MAX_RUNS=${shell} says what the daemon holds`);
        }
      } finally {
        ENV.WF_MAX_RUNS = '2';
      }
    },
  );
  s.test('the whole decision of a run the cap holds', async () => {
    const read = await decisionOn(stage, older.id);
    assert.deepEqual(read.decision, heldDecided);
    assert.deepEqual(read.decided?.held, { inFlight: 2, cap: 2 }, "the package's reading of it, which `nemia get runs` says");
  });
  s.test(
    "a watcher's run (`slot: none`) files its step at a full cap, counts against nothing and holds no other run — nor while its session runs on an answer",
    async () => {
      const watcher = await runPlaced(startRun({ brief: 'supervise this repository', repo: aRepo(), workflowDir: WATCHER }));
      const { runs: pass } = await runWith(b.e, tickRun());
      const watching = pass.find((a) => a.run.id === watcher.id)!;
      assert.deepEqual([watching.filed, watching.held, watching.inFlight], [['supervise'], undefined, false]);
      assert.deepEqual(
        pass.filter((a) => a.held).map((a) => [a.run.id, a.held]),
        [
          [younger.id, { inFlight: 2, cap: 2 }],
          [older.id, { inFlight: 2, cap: 2 }],
        ],
        'the work beside it waits as before, listed by id: the watcher took no slot',
      );
      const held = async () =>
        [...(await runWith(b.e, runSlots(b.e, listRuns(ROOT), settingsOf(ENV), noParents())))]
          .map(([id]) => id)
          .sort((x, y) => x.localeCompare(y));
      assert.deepEqual(await held(), [younger.id, older.id], 'between passes too');

      b.settle(`${watcher.id}-supervise`, 'succeeded', {
        outcome: 'blocked',
        summary: 'a run is ready',
        artifacts: [],
        needs: 'Merge it?',
      });
      for (let pass = 0; pass < 2; pass++)
        assert.equal(
          (await runWith(b.e, tickRun())).runs.find((a) => a.run.id === watcher.id)!.inFlight,
          false,
          `pass ${pass}: its own filing is not counted while its session runs`,
        );
      assert.deepEqual(await held(), [younger.id, older.id]);
    },
  );
  s.test(
    "REFUSED at `nemia start`, with nothing written: `slot: none` on a step of a workflow that has another — a slot is a run's",
    async () => {
      const before = runsWritten();
      const shapes: Record<string, string>[] = [
        { supervise: 'slot: none', implement: 'harness: claude' },
        { implement: 'harness: claude', supervise: 'after: implement\nslot: none' },
        { supervise: 'slot: none', review: 'after: supervise' },
      ];
      for (const steps of shapes)
        await assert.rejects(
          async () => await runPlaced(startRun({ brief: 'watch it', repo: aRepo(), workflowDir: folderOf(steps) })),
          refusedAs('Invalid', 'supervise: `slot: none`', '(WF_MAX_RUNS)', "a slot is a run's, not a step's"),
          Object.keys(steps).join(' + '),
        );
      assert.equal(runsWritten(), before, 'nothing written');
    },
  );
  s.test(
    'a run that finishes frees its slot on the next pass, and the run created first takes it — not the one first by id, nor by the order the store lists it in',
    async () => {
      b.settle(task(one), 'succeeded', SIGNED);
      const { runs: freed } = await runWith(b.e, tickRun());
      assert.deepEqual(b.filings.slice(-1), [task(older)], 'signed off: finished, and the pass files the run held longest');
      assert.deepEqual(
        [freed.find((a) => a.run.id === older.id)!.filed, freed.find((a) => a.run.id === younger.id)!.held],
        [['implement'], { inFlight: 2, cap: 2 }],
        'and holds the other',
      );
    },
  );
  s.test('a run called off while it runs frees its slot once the engine has stopped it, and the run held next takes it', async () => {
    b.settle(task(two), 'working');
    await runWith(b.e, cancelRun(two.id));
    assert.ok(b.stopped.includes(task(two)), 'its task asked to stop');
    b.settle(task(two), 'stopped');
    await runWith(b.e, tickRun());
    assert.deepEqual(b.filings.slice(-1), [task(younger)]);
  });
  s.test("the timeline counts the wait for a slot as the run's queue, on the decision's reading too", async () => {
    b.tasks.get(task(younger))!.filedAt = '2026-09-16T10:15:00.000Z';
    b.settle(task(younger), 'succeeded', SIGNED);
    const slot = { from: at(4), filedAt: '2026-09-16T10:15:00.000Z', ms: 71 * 60_000, queued: '1h11m' };
    const { timeline } = await runWith(b.e, decideRun(younger.id));
    assert.deepEqual(timeline.slot, slot, 'created at 09:04 and filed at 10:15: that wait is its queue');
    assert.deepEqual((await decidedOn(stage, younger.id)).timeline.slot, slot, 'the read the api serves says the same');
  });
  s.test(
    'a run waiting on `--after` counts only once filed: with one run in flight, a run started after it is filed — and the one after that is held at 2 of 2',
    async () => {
      const child = await started('child', at(5), { after: [older.id], isolate: true, repo: older.repo });
      const plain = await started('plain', at(6));
      const { runs: pass } = await runWith(b.e, tickRun());
      assert.deepEqual(b.filings.slice(-1), [task(plain)]);
      const waiting = pass.find((a) => a.run.id === child.id)!;
      assert.deepEqual([waiting.waiting.map((w) => w.run), waiting.held, waiting.inFlight], [[older.id], undefined, false]);

      const later = await started('later', at(7));
      const filed = b.filings.length;
      await runWith(b.e, tickRun());
      assert.equal(b.filings.length, filed);
      const listed = await listedBy();
      const childWord = stepRow(listedRow(listed, child.id), 'implement').message;
      assert.ok(childWord.startsWith(`waiting on ${older.id}`), childWord);
      assert.deepEqual(slotHeld(listed), [[later.id, 'implement', HELD]], `only ${later.id}`);
    },
  );
  s.test(
    "with no cap — WF_MAX_RUNS unset, or 0 — a pass files every run and writes nothing of a slot; before any pass, a shell's own cap, and none the daemon does not run with",
    async () => {
      const recorded = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'tick.json'), 'utf8')) as { sessions: number; runs: number };
      const listedHeld = async () => slotHeld(await listedBy());
      fs.rmSync(path.join(ROOT, 'tick.json'));
      ENV.WF_MAX_RUNS = undefined;
      assert.deepEqual(await listedHeld(), [], "before any pass has written its ceilings, the shell's own: with none, nothing is held");
      ENV.WF_MAX_RUNS = 'two';
      await assert.rejects(
        stage.main(['ls']),
        refusedAs('Invalid', 'WF_MAX_RUNS=two', 'WF_MAX_RUNS=2'),
        "a shell's own value that is not a count",
      );

      for (const cap of [undefined, '0']) {
        ENV.WF_MAX_RUNS = cap;
        const runs = [await started('fresh one', at(8)), await started('fresh two', at(9))];
        const { runs: pass } = await runWith(b.e, tickRun());
        assert.equal(recorded().runs, 0, `${cap}: the pass writes down that it runs with no cap`);
        for (const r of runs) assert.ok(b.filings.includes(task(r)), `${cap}: ${r.id} filed`);
        assert.deepEqual(
          pass.filter((a) => a.held),
          [],
        );
        assert.ok(runs.every((r) => runRecord(ROOT, r.id).slotHeldAt === undefined));
      }
      await started('fourth', at(10));
      ENV.WF_MAX_RUNS = '1';
      try {
        assert.deepEqual(await listedHeld(), [], 'not held by a cap the daemon does not run with');
      } finally {
        ENV.WF_MAX_RUNS = undefined;
      }
    },
  );
});

/** `findings` and `again`, as a looping review declares them. */
const LOOPING = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: { file: { type: 'string' }, line: { type: ['integer', 'null'] }, what: { type: 'string' } },
        required: ['file', 'line', 'what'],
        additionalProperties: false,
      },
    },
    again: { type: 'boolean' },
  },
  required: ['findings', 'again'],
  additionalProperties: false,
};
const FOUND = [{ file: 'src/flag.ts', line: 12, what: 'the flag is read before it is parsed' }];

describe('a run keeps its momentum: its first steps are filed with none, and everything after them — a step after another, a check, a round, a try `retries:` files and one `nemia retry` asks for — with 1', () => {
  let b!: import('./story.ts').Board;
  beforeAll(() => {
    const t = teardowns();
    emptyStore(undefined);
    t.onTestFinished(() => emptyStore(undefined));
    b = stage.board();
    return t.end;
  });
  const s = story(test);
  const priorityByStep = (id: string) =>
    Object.fromEntries(
      b.filings
        .filter((task) => task.startsWith(`${id}-`))
        .map((task) => [task.slice(id.length + 1), b.tasks.get(task)!.spec.priority ?? 'none']),
    );
  const advanced = async (id: string) => runWith(b.e, advanceRun(runRecord(ROOT, id)));
  s.test('every step that waits on nothing has no momentum, and the step that joins them has 1', async () => {
    const dir = folderOf({ left: '', right: '', join: 'after: left, right' });
    const run = await runPlaced(startRun({ brief: 'two halves', repo: aRepo(), workflowDir: dir }));
    assert.deepEqual((await advanced(run.id)).filed.sort(), ['left', 'right']);
    b.settle(`${run.id}-left`, 'succeeded', SIGNED);
    b.settle(`${run.id}-right`, 'succeeded', SIGNED);
    assert.deepEqual((await advanced(run.id)).filed, ['join']);
    assert.deepEqual(priorityByStep(run.id), { left: 0, right: 0, join: 1 });
  });
  s.test(
    "implement, its check, review looping back: round 2's implement, continued, and a new session of review each with 1, and each check with the checks' 2",
    async () => {
      const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
      fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\ncheck: npm test\n---\nimplement it\n');
      fs.writeFileSync(
        path.join(dir, 'review.md'),
        '---\nkind: step\nafter: implement\nplace: git\noutput: review.schema.json\nloop: implement\n---\nreview it\n',
      );
      fs.writeFileSync(path.join(dir, 'review.schema.json'), JSON.stringify(LOOPING, null, 2));
      const run = await runPlaced(startRun({ brief: 'add a flag', repo: aRepo(), workflowDir: dir, isolate: false }));
      const onRound = (step: string, n: number) => (n === 1 ? `${run.id}-${step}` : `${run.id}-${step}-try${n}`);
      const toReview = async (n: number, again: boolean) => {
        b.settle(
          onRound('implement', n),
          'succeeded',
          n === 1 ? SIGNED : { ...SIGNED, replies: [{ finding: 'src/flag.ts:12', answer: 'fixed', why: 'parsed first' }] },
        );
        assert.deepEqual((await advanced(run.id)).checked, ['implement'], `round ${n}: implement's check`);
        b.settle(`${onRound('implement', n)}-check`, 'succeeded', undefined, 0);
        assert.deepEqual((await advanced(run.id)).filed, ['review'], `round ${n}: review`);
        b.settle(onRound('review', n), 'succeeded', { ...SIGNED, findings: FOUND, again });
      };
      await advanced(run.id);
      await toReview(1, true);
      assert.deepEqual((await advanced(run.id)).looped, ['review']);
      await toReview(2, false);
      assert.deepEqual(priorityByStep(run.id), {
        implement: 0,
        'implement-check': 2,
        review: 1,
        'implement-try2': 1,
        'implement-try2-check': 2,
        'review-try2': 1,
      });
    },
  );
  s.test(
    "a try `retries:` files with 1 and its check with the checks' 2, and a try `nemia retry` asks for with a person's priority",
    async () => {
      const run = await runPlaced(
        startRun({
          brief: 'add a flag',
          repo: aRepo(),
          workflowDir: folderOf({ implement: 'check: npm test\nretries: 1', review: 'after: implement' }),
          isolate: false,
        }),
      );
      await advanced(run.id);
      b.settle(`${run.id}-implement`, 'succeeded', SIGNED);
      await advanced(run.id);
      b.settle(`${run.id}-implement-check`, 'failed', undefined, 1);
      assert.deepEqual((await advanced(run.id)).tried, ['implement']);
      b.settle(`${run.id}-implement-try2`, 'succeeded', SIGNED);
      assert.deepEqual((await advanced(run.id)).checked, ['implement']);
      b.settle(`${run.id}-implement-try2-check`, 'failed', undefined, 1);
      await runWith(b.e, retryRun(run.id, 'implement', { mode: 'fresh' }));
      assert.deepEqual((await advanced(run.id)).tried, ['implement']);
      assert.deepEqual(priorityByStep(run.id), {
        implement: 0,
        'implement-check': 2,
        'implement-try2': 1,
        'implement-try2-check': 2,
        'implement-try3': ASKED_PRIORITY,
      });
    },
  );
});

describe("the daemon's ceilings, as `nemia up`, `nemia tick` and `nemia get runs` read them: said in words before the first pass — REFUSED by name, exit 2, a value that does not read, before the store is taken or the engine asked", () => {
  let stop!: Error & { exitCode: number };
  let daemon!: string;
  beforeAll(() => {
    const t = teardowns();
    emptyStore(undefined);
    t.onTestFinished(() => {
      emptyStore(undefined);
      ENV.WF_VERIFY_REST = '1';
      ENV.WF_MAX_CONCURRENT = undefined;
    });
    stop = Object.assign(new Error('the engine was asked to tick'), { exitCode: 9 });
    daemon = path.join(ROOT, 'daemon.json');
    return t.end;
  });
  const daemonFile = () => (fs.existsSync(daemon) ? fs.readFileSync(daemon, 'utf8') : undefined);
  test('`nemia up` says both ceilings in words before its first pass, and the store it takes, once per start', async () => {
    const { e } = stoppedBy(stop);
    ENV.WF_MAX_CONCURRENT = '4';
    ENV.WF_MEMORY_RESERVED = '2Gi';
    const printed: string[] = [];
    const log = vi.spyOn(console, 'log');
    try {
      await assert.rejects(stage.main(['up'], e), (err) => err === stop);
      ENV.WF_MAX_RUNS = '2';
      await assert.rejects(stage.main(['up', '1000'], e), (err) => err === stop);
    } finally {
      printed.push(...log.mock.calls.flatMap((args) => [args.join(' ')]));
      log.mockRestore();
      ENV.WF_MAX_CONCURRENT = undefined;
      ENV.WF_MAX_RUNS = undefined;
      ENV.WF_MEMORY_RESERVED = undefined;
    }
    const memory = `   sessions admitted by memory: a session waits until what it asks — its step's memory:, where it names one — fits the machine above the 2Gi kept for the daemon and the machine, and a check waits until what it asks — what a session asks — fits, going before a newer session (WF_MEMORY_REQUEST, WF_CHECK_MEMORY_REQUEST, WF_MEMORY_RESERVED)`;
    const holds = `   holds ${ROOT} as pid ${process.pid} — a second daemon, the api or a nemia up, or a nemia tick, on this store is refused while it ticks (daemon.json)`;
    const promise = checkoutPromiseLine(runningRelease());
    const promised = promise ? [`   ${promise}`] : [];
    const kept = printed.filter((l) => l.includes('(WF_KEPT_TURNS)'));
    assert.equal(kept.length, 2, "each start says the room kept for a person's turn, WF_KEPT_TURNS unset keeping one");
    for (const line of kept) assert.match(line, /\b1 per pool\b.*\bat most 5 at once\b/);
    const daemonStarts = printed.filter((l) => / {2}daemon started {2}· /.test(l));
    assert.deepEqual(
      daemonStarts.map((l) => l.replace(/^\d\d:\d\d:\d\d {2}/, '').replace(/at \S+$/, 'at …')),
      [`pid ${process.pid}  daemon started  · first daemon on this store`, `pid ${process.pid}  daemon started  · last stopped at …`],
      'each start writes the feed its daemon started line, the second saying when the first stopped',
    );
    assert.deepEqual(
      printed.filter((l) => !daemonStarts.includes(l) && !kept.includes(l) && !l.includes('its list of skills was written')),
      [
        'up — every 4000ms, ^C to stop',
        '   sessions at work per pool: at most 4 at once — claude, codex, checks each a pool, programs under none (WF_MAX_CONCURRENT)',
        '   runs in flight: no cap (WF_MAX_RUNS)',
        memory,
        holds,
        ...promised,
        'up — every 1000ms, ^C to stop',
        '   sessions at work per pool: at most 4 at once — claude, codex, checks each a pool, programs under none (WF_MAX_CONCURRENT)',
        '   runs in flight: at most 2 at once — a run with nothing filed waits for a slot, oldest first (WF_MAX_RUNS)',
        memory,
        holds,
        ...promised,
      ],
      'the store taken is said once per start; daemon.store.test.ts has the rest of it',
    );
  });
  const rows: Array<[name: string, env: Record<string, string>, argv: string[] | 'pass', facts: string[], engineAskedFirst: boolean]> = [
    ['WF_MAX_RUNS=two, by `nemia up`', { WF_MAX_RUNS: 'two' }, ['up'], ['WF_MAX_RUNS=two', 'WF_MAX_RUNS=2'], false],
    ['WF_MAX_RUNS=two, by `nemia tick`', { WF_MAX_RUNS: 'two' }, ['tick'], ['WF_MAX_RUNS=two', 'WF_MAX_RUNS=2'], true],
    ['WF_MAX_RUNS=two, by `nemia get runs`', { WF_MAX_RUNS: 'two' }, ['ls'], ['WF_MAX_RUNS=two', 'WF_MAX_RUNS=2'], true],
    ['WF_MAX_CONCURRENT=-3, by `nemia up`', { WF_MAX_CONCURRENT: '-3' }, ['up'], ['WF_MAX_CONCURRENT=-3', 'WF_MAX_CONCURRENT=4'], false],
    ['WF_MAX_CONCURRENT=-3, by `nemia tick`', { WF_MAX_CONCURRENT: '-3' }, ['tick'], ['WF_MAX_CONCURRENT=-3', 'WF_MAX_CONCURRENT=4'], true],
    ['WF_KEPT_TURNS=some, by `nemia up`', { WF_KEPT_TURNS: 'some' }, ['up'], ['WF_KEPT_TURNS=some', 'WF_KEPT_TURNS=1'], false],
    ['WF_KEPT_TURNS=some, by `nemia tick`', { WF_KEPT_TURNS: 'some' }, ['tick'], ['WF_KEPT_TURNS=some', 'WF_KEPT_TURNS=1'], true],
    ['WF_VERIFY_REST=true, by `nemia up`', { WF_VERIFY_REST: 'true' }, ['up'], ['WF_VERIFY_REST=true', 'WF_VERIFY_REST=1'], false],
    ['WF_VERIFY_REST=true, by `nemia tick`', { WF_VERIFY_REST: 'true' }, ['tick'], ['WF_VERIFY_REST=true', 'WF_VERIFY_REST=1'], false],
    ['WF_VERIFY_REST=true, by a pass', { WF_VERIFY_REST: 'true' }, 'pass', ['WF_VERIFY_REST=true', 'WF_VERIFY_REST=1'], false],
  ];
  for (const [name, env, argv, facts, engineAskedFirst] of rows)
    test(`REFUSED: ${name}`, async () => {
      await started('first', at(1));
      const held = daemonFile();
      const { e, own } = stoppedBy(stop);
      if (engineAskedFirst) Object.assign(e, { tick: () => Effect.succeed(QUIET) });
      Object.assign(ENV, env);
      vi.spyOn(console, 'log');
      try {
        await assert.rejects(argv === 'pass' ? runWith(e, tickRun()) : stage.main(argv, e), (err: Error & { exitCode?: number }) => {
          assert.equal(err.exitCode, 2, err.message);
          names(err.message, ...facts);
          return true;
        });
      } finally {
        for (const key of Object.keys(env)) delete ENV[key];
        ENV.WF_VERIFY_REST = '1';
        vi.restoreAllMocks();
      }
      assert.deepEqual(
        own.filings,
        [],
        engineAskedFirst ? 'nothing filed by the pass that refused' : 'nothing filed: the engine was not asked',
      );
      if (name.startsWith('WF_MAX_CONCURRENT') && argv[0] === 'up') assert.equal(daemonFile(), held, 'the store is not taken');
    });
});

describe('a card becomes a run: filed with its factory and its gate, queued, it waits at a cap of 1 while a run is in flight, and starts when a slot frees, the oldest queued first, one a pass — removed, its run naming it, as `nemia tick`, `nemia decide` and `nemia up` say', () => {
  let b!: import('./story.ts').Board;
  let solo!: string;
  let busy!: Run;
  let run!: Run;
  beforeAll(() => {
    const t = teardowns();
    emptyStore('1');
    t.onTestFinished(() => emptyStore(undefined));
    b = ticking();
    solo = aSoloFactory(['dev', 'one']);
    fs.mkdirSync(path.join(solo, 'workflows', 'one'));
    fs.writeFileSync(path.join(solo, 'workflows', 'one', 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(
      path.join(solo, 'workflows', 'one', 'implement.md'),
      '---\nkind: step\nplace: git\nagent: implementer\n---\nimplement it\n',
    );
    return t.end;
  });
  const s = story(test);
  let name = '';
  let file = '';
  s.test('`nemia inbox add <file> --factory` files a card whose gate is in its file, and `nemia get cards` lists both', async () => {
    const idea = path.join(fs.mkdtempSync(path.join(ROOT, 'given-')), 'idea.md');
    fs.writeFileSync(idea, '---\nworkflow: dev\ngate: review\n---\nCache the views between passes\n');
    ({ name } = (await added({ idea: fs.readFileSync(idea, 'utf8'), factory: 'solo' })).card);
    file = path.join(INBOX, `${name}.md`);
    assert.equal(cardAt(file), '---\nworkflow: dev\ngate: review\nfactory: solo\n---\nCache the views between passes\n');
    const [listed] = (await listedLines()).filter((l) => l.startsWith(name));
    assert.ok(listed.includes('gate: review') && listed.includes('factory: solo'), listed);
  });
  s.test(
    "`nemia inbox queue` marks it, says its place and that it starts on its factory's repository for its workflow, and keeps the card file's time — a queue is no edit of the idea, and `--off` takes it back as old still",
    async () => {
      const filed = new Date('2026-09-16T08:00:00.000Z');
      plantCard(ROOT, name, cardAt(file), filed.toISOString());
      const queued = await queuedBy(name);
      const when = /^queued: (.*)$/m.exec(cardAt(file))![1];
      assert.deepEqual(
        [queued.was, queued.queued, queued.place, queued.of, queued.factoryRepo],
        ['queued', when, 1, 1, solo],
        "queued at the time its file says, 1 of 1, on its factory's repository for its workflow",
      );
      assert.match(
        (await listedLines()).find((l) => l.startsWith(name))!,
        /  queued 1 of 1$/,
      );
      assert.equal(filedAtOf(name), filed.toISOString(), 'as old as it was');
      await queuedBy(name, '--off');
      assert.doesNotMatch(cardAt(file), /^queued: /m, 'taken back');
      assert.equal(filedAtOf(name), filed.toISOString(), 'and as old still');
      await queuedBy(name);
      assert.match(cardAt(file), /^queued: /m, 'queued again');
      const fresh = addToInbox({ text: 'Filed now', workflow: 'dev', factory: 'solo' });
      assert.ok(
        new Date(filedAtOf(fresh.card.name) ?? 0) > filed,
        'nemia inbox add writes a card at the time it is filed: it is the queue that keeps the time',
      );
      dropCard(ROOT, fresh.card.name);
    },
  );
  s.test('at a cap of 1, with a run in flight, the queued cards wait, pass after pass', async () => {
    busy = await started('busy', at(1));
    aCard('z-old-c3d4', { workflow: 'one', queued: '2026-09-16T09:00:00.000Z', factory: 'solo' }, 'Old');
    aCard('m-parked-e5f6', { workflow: 'dev', factory: 'solo' }, 'Parked, not queued');
    const waited = await runWith(b.e, tickRun());
    assert.deepEqual([waited.queue, b.filings, fromCard('z-old-c3d4')], [undefined, [`${busy.id}-implement`], []]);
    assert.deepEqual((await runWith(b.e, tickRun())).queue, undefined, 'and on every pass the run is in flight');
    assert.ok(cardText(ROOT, 'z-old-c3d4') !== null && cardText(ROOT, path.basename(file, '.md')) !== null);
  });
  s.test(
    'the pass that sees that run finish starts the card queued first — by when it was queued, not by its name — and only it',
    async () => {
      b.settle(`${busy.id}-implement`, 'succeeded', SIGNED);
      const freed = await runWith(b.e, tickRun());
      const [old] = fromCard('z-old-c3d4');
      assert.deepEqual(freed.queue, { card: 'z-old-c3d4', run: old.id });
      assert.deepEqual([held(file), fromCard(name)], [true, []], 'one card a pass');
    },
  );
  s.test("the card's run is counted before any other card: the next pass files its roots, and the next card waits behind it", async () => {
    const [old] = fromCard('z-old-c3d4');
    const counted = await runWith(b.e, tickRun());
    assert.deepEqual([counted.queue, b.filings, fromCard(name)], [undefined, [`${busy.id}-implement`, `${old.id}-implement`], []]);
  });
  s.test(
    "once its slot frees, the factory's card starts in its factory, on its one repository: `nemia tick` says `started <card> as <run>`, the card is kept, listed as started, its run records where it came from and its gate, and its roots are filed on the pass after",
    async (c) => {
      const [old] = fromCard('z-old-c3d4');
      b.settle(`${old.id}-implement`, 'succeeded', SIGNED);
      const ticked = await printedBy(c, ['tick']);
      [run] = fromCard(name);
      assert.ok(run, 'a run started from the card');
      assert.equal(ticked[0], `started ${name} as ${run.id}`);
      assert.deepEqual(
        [run.brief, run.repo, run.workflowDir, run.factory, run.isolate, run.from, run.gates?.includes('review'), held(file)],
        ['Cache the views between passes', solo, path.join(solo, 'workflows', 'dev'), 'solo', true, { inbox: name }, true, true],
      );
      assert.deepEqual(
        [readInbox().find((l) => l.name === name)?.startedAs, /^queued:/m.test(cardAt(file))],
        [[run.id], false],
        'the card kept, listed as started as its run, its queued: line taken off',
      );
      const next = await runWith(b.e, tickRun());
      assert.deepEqual(
        [next.queue, b.filings.at(-1)],
        [undefined, `${run.id}-implement`],
        'its roots filed on the next pass, and nothing more started',
      );
    },
  );
  s.test("the run's decision names the card the run came from, as its lines say it", async () => {
    assert.equal(runLines((await decisionOn(stage, run.id)).run).fromNote, `from inbox card ${name}`);
  });
  s.test(
    '`--off` and `nemia delete cards/<name>` take a card back, and a free slot starts nothing — nor a card never queued; `--workflow` writes both',
    async () => {
      await runWith(b.e, cancelRun(run.id));
      b.settle(`${run.id}-implement`, 'stopped');
      const bare = addToInbox({ text: 'No workflow yet', factory: 'solo' });
      assert.equal((await queuedBy(bare.card.name, '--off')).was, 'not queued', 'nothing to take back');
      await queuedBy(bare.card.name, '--workflow', 'dev');
      assert.match(cardAt(bare.file), /^---\nworkflow: dev\nqueued: \S+\nfactory: solo\n---\nNo workflow yet\n$/, '--workflow writes both');
      assert.equal((await queuedBy(bare.card.name, '--off')).was, 'taken back');
      assert.equal(cardAt(bare.file), `---\nworkflow: dev\nfactory: solo\n---\nNo workflow yet\n`);
      const runs = listRuns(ROOT).length;
      assert.deepEqual([(await runWith(b.e, tickRun())).queue, listRuns(ROOT).length], [undefined, runs], 'taken back: not started');
      await queuedBy(bare.card.name);
      await handled(INBOX_RM, { name: bare.card.name }, { e: stage.board().e, place: stage.place().place, env: ENV });
      assert.deepEqual(
        [(await runWith(b.e, tickRun())).queue, listRuns(ROOT).length],
        [undefined, runs],
        'queued, then dropped: nothing to start',
      );
      assert.ok(cardText(ROOT, 'm-parked-e5f6') !== null, 'a card not queued is never started');
    },
  );
  s.test('REFUSED: `nemia inbox queue --workflow` given a path, a card naming its workflow by its name; the card unchanged', async () => {
    const card = addToInbox({ text: 'Queued on a folder', factory: 'solo' });
    const before = cardAt(card.file);
    const folder = path.join(solo, 'workflows', 'dev');
    await assert.rejects(
      queuedBy(card.card.name, '--workflow', folder),
      refusedAs('Invalid', `--workflow ${folder}`, 'Nothing was queued.'),
    );
    assert.equal(cardAt(card.file), before);
    await handled(INBOX_RM, { name: card.card.name }, { e: stage.board().e, place: stage.place().place, env: ENV });
  });
  s.test('a queued card that names no factory starts on the repository the daemon runs in, as `nemia start` takes `.`', async () => {
    const daemons = aRepoWith('dev');
    const { card } = addToInbox({ text: 'Anywhere the daemon is', workflow: 'dev' });
    await queuedBy(card.name);
    const pass = await runWith(b.e, tickRun({ repo: daemons }));
    const [started] = fromCard(card.name);
    assert.deepEqual(
      [pass.queue, started?.repo, started?.workflowDir],
      [{ card: card.name, run: started.id }, daemons, path.join(daemons, 'workflows', 'dev')],
    );
    await runWith(b.e, cancelRun(started.id));
  });
  s.test('`nemia up` logs a card it starts as `nemia tick` does, a time before it', async () => {
    aCard('up-card-a1b2', { workflow: 'dev', queued: at(30), factory: 'solo' }, 'Show the flag');
    let passes = 0;
    const stop = new Error('the test stops the daemon');
    Object.assign(b.e, {
      tick: () =>
        ++passes > 1
          ? Effect.die(stop)
          : Effect.succeed({ ...QUIET, views: [{ id: 'at-work', phase: 'running' }] as unknown as (typeof QUIET)['views'] }),
    });
    const printed: string[] = [];
    const log = vi.spyOn(console, 'log');
    try {
      await assert.rejects(stage.main(['up', '1']), (err) => err === stop);
    } finally {
      printed.push(...log.mock.calls.flatMap((args) => [args.join(' ')]));
      log.mockRestore();
      Object.assign(b.e, { tick: () => Effect.succeed(QUIET) });
    }
    const [upRun] = fromCard('up-card-a1b2');
    assert.ok(
      printed.some((l) => new RegExp(`^\\d\\d:\\d\\d:\\d\\d  started up-card-a1b2 as ${upRun.id}$`).test(l)),
      printed.join('\n'),
    );
  });
});

describe("the queue's failures: a card whose start is refused — its workflow gone, its factory naming no repository for it, refused on the daemon's repository or its factory's — is left as it is, said once and passed over while it reads the same, and the card behind it has its turn", () => {
  let b!: import('./story.ts').Board;
  beforeAll(() => {
    const t = teardowns();
    t.onTestFinished(() => emptyStore(undefined));
    b = ticking();
    return t.end;
  });
  const s = story(test);
  s.test(
    'REFUSED: a card whose workflow is gone is left queued as it is, named on `nemia tick` and in `nemia get cards`, the card behind it starts on the next pass, and queued again with its workflow back it starts',
    async (c) => {
      emptyStore(undefined);
      const repo = fs.realpathSync(aRepoWith('dev'));
      const gone = aCard('gone-a1b2', { workflow: 'nope', queued: '2026-09-16T09:00:00.000Z' }, 'Its workflow is gone');
      aCard('behind-c3d4', { workflow: 'dev', queued: '2026-09-16T09:05:00.000Z' }, 'Behind it');
      const text = cardAt(gone);

      const was = process.cwd();
      process.chdir(repo);
      let line: string;
      try {
        [line] = await printedBy(c, ['tick']);
      } finally {
        process.chdir(was);
      }
      names(
        line,
        `gone-a1b2 not started on ${repo}: gone-a1b2.md: \`workflow: nope\``,
        `no workflow folder at ${path.join(INBOX, 'nope')}`,
        `nemia inbox queue gone-a1b2 --off, then nemia inbox queue gone-a1b2`,
      );
      assert.deepEqual([cardAt(gone), listRuns(ROOT)], [text, []], 'the card as it was, and no run');
      const listed = (await listedLines()).find((l) => l.startsWith('gone-a1b2'))!;
      names(listed, 'workflow: nope', 'queued 1 of 2 — not started at ', 'gone-a1b2.md: `workflow: nope`');

      const next = await runWith(b.e, tickRun({ repo }));
      const [behind] = fromCard('behind-c3d4');
      assert.deepEqual(next.queue, { card: 'behind-c3d4', run: behind.id }, 'not tried again: the card behind it starts');
      assert.deepEqual(
        [(await runWith(b.e, tickRun({ repo }))).queue, fromCard('gone-a1b2')],
        [undefined, []],
        'the refused card waits for a person',
      );

      fs.mkdirSync(path.join(repo, 'workflows', 'nope'));
      fs.writeFileSync(path.join(repo, 'workflows', 'nope', 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
      fs.writeFileSync(path.join(repo, 'workflows', 'nope', 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
      await queuedBy('gone-a1b2', '--off');
      await queuedBy('gone-a1b2');
      const retried = await runWith(b.e, tickRun({ repo }));
      const [back] = fromCard('gone-a1b2');
      assert.deepEqual(retried.queue, { card: 'gone-a1b2', run: back.id });
      assert.deepEqual(rowNames(ROOT, 'card_tries'), [], 'its refusal removed once the card no longer read as refused');
    },
  );
  s.test(
    "an old card whose `repo:` names elsewhere — a folder deleted since — still reads and keeps its place, and is started on its factory's repository, its repo: said as not read",
    async (c) => {
      emptyStore(undefined);
      const solo = aSoloFactory(['dev']);
      const doomed = aRepoWith('dev');
      aCard('gone-a1b2', { workflow: 'dev', repo: doomed, factory: 'solo', queued: '2026-09-16T09:00:00.000Z' }, 'Elsewhere');
      fs.rmSync(doomed, { recursive: true, force: true });
      assert.equal(readInbox().find((l) => l.name === 'gone-a1b2')?.error, null, 'it reads');
      const ticked = await printedBy(c, ['tick']);
      const [run] = fromCard('gone-a1b2');
      assert.ok(run, ticked.join('\n'));
      assert.deepEqual([run.factory, run.repo], ['solo', solo]);
      names(ticked[0], `started gone-a1b2 as ${run.id}`, `repo: ${doomed}`, 'retired');
    },
  );
  s.test(
    'REFUSED in a factory of two repositories that names none for its workflow: tried on none, remembered on none and passed over, and tried again once the attach names one',
    async () => {
      emptyStore(undefined);
      const [first, second] = [aRepo(), aRepo()];
      for (const r of [first, second]) fs.cpSync(TEAM, path.join(r, 'workflows'), { recursive: true });
      addFactoryAt(ROOT, { name: 'duo', volumes: [first, second].map((r) => `${r}:rw`) });
      attachWorkflowAt(ROOT, { factory: 'duo', workflow: 'dev' });
      aCard('duo-card', { workflow: 'dev', repo: '/elsewhere', factory: 'duo', queued: at(1) }, 'Build it in duo.');
      const daemons = aRepoWith('dev');
      const refused = await runWith(b.e, tickRun({ repo: daemons }));
      assert.ok(refused.queue && 'refused' in refused.queue, JSON.stringify(refused.queue));
      assert.equal(refused.queue.on, undefined, 'tried on no daemon');
      names(refused.queue.refused, 'nemia edit factories/duo', path.basename(first), path.basename(second));
      assert.equal(atRoot(Effect.flatMap(CardDoor, (door) => door.tries.list())).get('duo-card')?.repo, '', 'remembered on none');
      assert.deepEqual([(await runWith(b.e, tickRun({ repo: daemons }))).queue, listRuns(ROOT)], [undefined, []], 'passed over');
      attachWorkflowAt(ROOT, { factory: 'duo', workflow: 'dev', repo: path.basename(second) });
      const started = await runWith(b.e, tickRun({ repo: daemons }));
      const [run] = fromCard('duo-card');
      assert.deepEqual(
        [started.queue, run?.factory, run?.repo],
        [{ card: 'duo-card', run: run?.id, ignoredRepo: '/elsewhere' }, 'duo', second],
        'on the repository wired, its old repo: said as not read',
      );
      await runWith(b.e, cancelRun(run.id));
    },
  );
  s.test(
    "REFUSED on the repository it was tried on: a card that names no repository, refused on the daemon's, is passed over by every pass there, and started by a pass in a repository that has its workflow",
    async () => {
      emptyStore(undefined);
      const none = aRepoWith();
      const dev = aRepoWith('dev');
      const { card } = addToInbox({ text: 'Wherever the daemon is', workflow: 'dev' });
      await queuedBy(card.name);

      const refused = await runWith(b.e, tickRun({ repo: none }));
      assert.ok(refused.queue && 'refused' in refused.queue, JSON.stringify(refused.queue));
      assert.equal(refused.queue.on, none);
      const line = queueLine(refused.queue);
      assert.ok(line.startsWith(`${card.name} not started on ${none}: ${card.name}.md: `), line);
      names(line, '`workflow: dev`', 'no workflow folder at ', 'run nemia up in the repository it is about');
      assert.deepEqual(
        [(await runWith(b.e, tickRun({ repo: none }))).queue, listRuns(ROOT)],
        [undefined, []],
        'passed over on the same repository',
      );
      assert.match((await listedLines())[0], new RegExp(` — not started at \\S+ on ${escaped(none)}: `));

      const started = await runWith(b.e, tickRun({ repo: dev }));
      const [run] = fromCard(card.name);
      assert.deepEqual([started.queue, run?.repo], [{ card: card.name, run: run.id }, dev]);
    },
  );
  s.test(
    "REFUSED on its factory's repository: a card of a workflow its factory has not attached is tried there, and passed over by every pass after, from a daemon anywhere",
    async () => {
      emptyStore(undefined);
      const solo = aSoloFactory([]);
      const daemons = aRepoWith('dev');
      aCard('unattached-card', { workflow: 'dev', factory: 'solo' }, 'Build it in solo.');
      await queuedBy('unattached-card');
      const refused = await runWith(b.e, tickRun({ repo: daemons }));
      assert.ok(refused.queue && 'refused' in refused.queue, JSON.stringify(refused.queue));
      assert.equal(refused.queue.on, undefined, "the card's factory names the repository, not the daemon");
      assert.ok(refused.queue.refused.startsWith('dev: the factory solo does not offer this workflow'), refused.queue.refused);
      names(refused.queue.refused, 'nemia edit factories/solo');
      assert.equal(atRoot(Effect.flatMap(CardDoor, (door) => door.tries.list())).get('unattached-card')?.repo, solo);
      assert.deepEqual(
        [(await runWith(b.e, tickRun({ repo: daemons }))).queue, listRuns(ROOT)],
        [undefined, []],
        'passed over on the same repository',
      );
      const [line] = await listedLines();
      names(line, ' — not started at ', `on ${solo}, its factory's repository for its workflow: dev: `);
      assert.doesNotMatch(line, /run nemia up/);
    },
  );
  s.test(
    "REFUSED as shipped: a card that names no factory is refused from a daemon in a repository one factory alone holds, said with no start's flag, and not tried again; with `factory:` written it starts in it; one that names default is refused",
    async (c) => {
      asShipped(c);
      emptyStore(undefined);
      const solo = aSoloFactory(['dev']);
      const file = aCard('loose-card', { workflow: 'dev', queued: at(1) }, 'Build it, somewhere.');
      const refused = await runWith(b.e, tickRun({ repo: solo }));
      assert.ok(refused.queue && 'refused' in refused.queue, JSON.stringify(refused.queue));
      assert.equal(refused.queue.on, undefined, 'refused wherever the daemon runs');
      names(
        refused.queue.refused,
        'nemia get card loose-card: this card names no factory',
        '`factory: <name>`',
        'one of solo;',
        'nemia inbox add "<idea>" --factory <name>',
      );
      assert.doesNotMatch(refused.queue.refused, /--factory <name>;|at start/, 'a daemon has no flag to give');
      assert.doesNotMatch(queueLine(refused.queue), / not started on |run nemia up in the repository/);
      assert.deepEqual([(await runWith(b.e, tickRun({ repo: solo }))).queue, listRuns(ROOT)], [undefined, []], 'the refusal lasts');
      const [line] = await listedLines();
      assert.match(line, /^loose-card .* — not started at \S+: nemia get card loose-card: this card names no factory, /);
      assert.doesNotMatch(line, /run nemia up in the repository/);

      plantCard(ROOT, 'loose-card', cardAt(file).replace('---\nworkflow: dev', '---\nworkflow: dev\nfactory: solo'));
      const pass = await runWith(b.e, tickRun({ repo: aRepoWith('dev') }));
      const [run] = fromCard('loose-card');
      assert.deepEqual([pass.queue, run?.factory, run?.repo], [{ card: 'loose-card', run: run?.id }, 'solo', solo]);

      aCard('default-card', { workflow: 'dev', factory: 'default', queued: at(2) }, 'Build it in the history.');
      const history = await runWith(b.e, tickRun({ repo: solo }));
      assert.ok(history.queue && 'refused' in history.queue, JSON.stringify(history.queue));
      assert.ok(history.queue.refused.startsWith('`default` is the default factory'), history.queue.refused);
      names(history.queue.refused, '`factory: <name>` in ', 'nemia get card default-card, one of solo.');
      assert.deepEqual(fromCard('default-card'), []);
    },
  );
});

describe('REFUSED by name at shipped defaults: `nemia inbox queue` of a name with no card, with no name, of a card with no workflow, of one already queued and of one a run was started from — and as shipped, of one that names no factory or default — writing nothing and starting nothing', () => {
  let repo!: string;
  let bare!: ReturnType<typeof addToInbox>;
  let x!: Run;
  let before!: { [k: string]: string };
  let runs!: number;
  beforeAll(async () => {
    const t = teardowns();
    emptyStore(undefined);
    t.onTestFinished(() => emptyStore(undefined));
    aSoloFactory(['dev']);
    repo = aRepoWith('dev');
    bare = addToInbox({ text: 'No workflow yet', factory: 'solo' });
    aCard('queued-a1b2', { workflow: 'dev', queued: '2026-09-16T09:00:00.000Z', factory: 'solo' }, 'Queued already');
    aCard('kept-a1b2', { workflow: 'dev', factory: 'solo' }, 'Started already');
    aCard('loose', { workflow: 'dev' }, 'Build it, somewhere.');
    aCard('history', { workflow: 'dev', factory: 'default' }, 'Build it in the history.');
    x = await started('x', at(1));
    plantRun(
      ROOT,
      'started-already-zz99',
      JSON.stringify({ ...runRecord(ROOT, x.id), id: 'started-already-zz99', from: { inbox: 'kept-a1b2' } }),
    );
    before = cards();
    runs = listRuns(ROOT).length;
    return t.end;
  });
  const cards = () => Object.fromEntries(cardNames(ROOT).map((name) => [name, cardText(ROOT, name) ?? '']));
  const queue = (...argv: string[]) => queuedBy(...argv);
  const rows: Array<[string, () => [() => Promise<unknown>, 'NotFound' | 'Conflict' | 'Invalid', string[], shipped?: boolean]]> = [
    [
      'a name with no card',
      () => [
        () => queue('no-such-card'),
        'NotFound',
        ['no card no-such-card in the inbox', bare.card.name, 'nemia inbox queue <name>', 'nemia inbox add "<idea>"'],
      ],
    ],
    ['no name', () => [() => queue(), 'Invalid', ['the name of the card', 'nemia inbox queue <name> [--workflow <name>] [--off]']]],
    ['a name that leaves the inbox', () => [() => queue('../runs/x'), 'Invalid', ["`../runs/x` is not a card's name"]]],
    [
      'a card with no workflow',
      () => [
        () => queue(bare.card.name),
        'Invalid',
        [`${bare.card.name}.md: no workflow`, `nemia inbox queue ${bare.card.name} --workflow <w>`],
      ],
    ],
    [
      '--off and --workflow at once',
      () => [() => queue(bare.card.name, '--off', '--workflow', 'dev'), 'Invalid', ['--off', '--workflow', 'give one of them']],
    ],
    [
      '--workflow with no value',
      () => [() => queue(bare.card.name, '--workflow'), 'Invalid', ['--workflow takes the workflow the card starts on']],
    ],
    [
      'a second name',
      () => [() => queue(bare.card.name, 'another'), 'Invalid', ['nemia inbox queue queues one card', 'another is a second']],
    ],
    [
      '--workflow given as a path',
      () => [() => queue(bare.card.name, '--workflow', './flows/dev'), 'Invalid', ['./flows/dev', 'Nothing was queued.']],
    ],
    [
      'a workflow its factory does not attach, naming the attach',
      () => [() => queue(bare.card.name, '--workflow', 'triage'), 'Invalid', ['nemia edit factories/solo', 'Nothing was queued.']],
    ],
    [
      'a card already queued',
      () => [
        () => queue('queued-a1b2'),
        'Conflict',
        ['queued-a1b2.md: already queued', '1 in the queue', 'nemia inbox queue queued-a1b2 --off'],
      ],
    ],
    [
      "a card a run's record names as started",
      () => [() => queue('kept-a1b2'), 'Conflict', ['kept-a1b2.md: this card was started as started-already-zz99', 'nemia inbox add']],
    ],
    [
      'and its start, of the same kind',
      () => [
        async () => await runPlaced(startFromInbox({ name: 'kept-a1b2', callerRepo: repo })),
        'Conflict',
        ['kept-a1b2.md: this card was started as started-already-zz99'],
      ],
    ],
    [
      'a start of a card not there',
      () => [
        async () => await runPlaced(startFromInbox({ name: 'no-such-card', callerRepo: repo })),
        'NotFound',
        ['no card no-such-card in the inbox', 'nemia start '],
      ],
    ],
    [
      'as shipped, a card that names no factory',
      () => [
        () => queue('loose'),
        'Invalid',
        [
          'nemia get card loose: this card names no factory',
          '`factory: <name>`',
          'one of solo',
          'nemia inbox queue loose.',
          'Nothing was queued.',
        ],
        true,
      ],
    ],
    [
      'as shipped, a card that names default',
      () => [
        () => queue('history'),
        'Invalid',
        ['`default` is the default factory', '`factory: <name>` in ', 'nemia get card history, one of solo.', 'Nothing was queued.'],
        true,
      ],
    ],
  ];
  for (const [name, later] of rows)
    test(name, async (c) => {
      const [refused, tag, facts, shipped] = later();
      if (shipped) asShipped(c);
      await assert.rejects(refused, refusedAs(tag, ...facts));
      assert.deepEqual(cards(), before, 'nothing written');
      assert.equal(listRuns(ROOT).length, runs, 'nothing started');
    });
  test('as shipped, `--off` still takes back a card queued by hand that names no factory, and a card of a factory queues', async (c) => {
    asShipped(c);
    const older = aCard('older', { workflow: 'dev', queued: at(1) }, 'Queued before the rule.');
    await queuedBy('older', '--off');
    assert.doesNotMatch(cardAt(older), /queued:/);
    const placed = aCard('placed', { workflow: 'dev', factory: 'solo' }, 'Build it in solo.');
    await queuedBy('placed');
    assert.match(cardAt(placed), /^queued: \S+$/m);
  });
});

test('a card queued, then started by hand, is not started twice — nor once its run is forgotten, its queued: line gone — nor, when that line could not be taken off, by any pass after', async (t) => {
  emptyStore(undefined);
  t.onTestFinished(() => emptyStore(undefined));
  const b = ticking();
  aSoloFactory(['dev']);
  const removed = addToInbox({ text: 'Started by hand', workflow: 'dev', factory: 'solo' });
  await queuedBy(removed.card.name);
  await printedBy(t, ['start', removed.file]);
  assert.equal(fromCard(removed.card.name).length, 1);
  assert.deepEqual(
    [(await runWith(b.e, tickRun())).queue, (await runWith(b.e, tickRun())).queue, fromCard(removed.card.name).length],
    [undefined, undefined, 1],
  );
  const [byHand] = fromCard(removed.card.name);
  dropRun(ROOT, byHand.id);
  assert.deepEqual(
    [
      readInbox().find((l) => l.name === removed.card.name)?.startedAs,
      readInbox().find((l) => l.name === removed.card.name)?.queued,
      (await runWith(b.e, tickRun())).queue,
      fromCard(removed.card.name),
    ],
    [[], undefined, undefined, []],
    'its run forgotten, the card is started as nothing and out of the queue, and the tick does not start it again',
  );

  const stuck = addToInbox({ text: 'Started by hand, and left behind', workflow: 'dev', factory: 'solo' });
  await queuedBy(stuck.card.name);
  await runPlaced(
    Effect.gen(function* () {
      const door = yield* CardDoor;
      const failing: CardDoorShape = {
        ...door,
        cards: { ...door.cards, rewrite: () => Effect.die(Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })) },
      };
      return yield* startFromInbox({ name: stuck.card.name, callerRepo: process.cwd() }).pipe(Effect.provideService(CardDoor, failing));
    }),
  );
  assert.deepEqual([held(stuck.file), fromCard(stuck.card.name).length], [true, 1], 'kept, and started once');
  assert.deepEqual(readInbox().find((l) => l.name === stuck.card.name)!.queued, {
    at: /^queued: (.*)$/m.exec(cardAt(stuck.file))![1],
    place: null,
  });
  assert.deepEqual(
    [(await runWith(b.e, tickRun())).queue, (await runWith(b.e, tickRun())).queue, fromCard(stuck.card.name).length],
    [undefined, undefined, 1],
    'not started again',
  );
});

test('a record that does not read as a run stops no other run: the pass files the rest, and says once, on stderr, which record it left out and why', async (t) => {
  emptyStore(undefined);
  t.onTestFinished(() => emptyStore(undefined));
  const b = ticking();
  const run = await started('a run beside a broken one', at(1));
  plantRun(ROOT, 'r-broken', JSON.stringify({ id: 'r-broken', brief: 'written by hand' }));
  const err = vi.spyOn(process.stderr, 'write');
  let written: string[] = [];
  const errs = () => written;
  try {
    const ticked = await printedBy(t, ['tick']);
    assert.deepEqual(b.filings, [`${run.id}-implement`]);
    assert.ok(!ticked.some((l) => l.includes('r-broken')), ticked.join('\n'));
    const listed = await listedBy();
    assert.ok(
      listed.runs.some((r) => r.run.id === run.id),
      listed.runs.map((r) => r.run.id).join(', '),
    );
    await runWith(b.e, tickRun());
  } finally {
    written = err.mock.calls.flatMap(([chunk]) => [String(chunk)]);
    err.mockRestore();
    dropRun(ROOT, 'r-broken');
  }
  const leftOut = errs().filter((l) => l.startsWith('left out: run r-broken: its record, '));
  assert.equal(leftOut.length, 1, `said once a process, pass after pass: ${errs().join('')}`);
  assert.ok(leftOut[0].includes('does not read as a run: its `workspace` is missing'), leftOut[0]);
});

test('a try the tick wrote down is read only as the tick writes it: a file whose `refused` is no boolean, or missing, or that is no try at all, is none — the card is tried again — and a key beside the five is left unread', () => {
  emptyStore(undefined);
  const queue = path.join(ROOT, 'queue');
  fs.mkdirSync(queue, { recursive: true });
  const kept = { at: '2026-09-16T09:00:00.000Z', text: 'the card', repo: '/r', why: 'no workflow', refused: true };
  const files: Record<string, unknown> = {
    kept: { ...kept, by: 'a newer tick' },
    yes: { ...kept, refused: 'yes' },
    unsaid: { at: kept.at, text: kept.text, repo: kept.repo, why: kept.why },
    unrepo: { ...kept, repo: 7 },
    list: [kept],
  };
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(queue, `${name}.json`), JSON.stringify(body));
  fs.writeFileSync(path.join(queue, 'torn.json'), '{"at": "2026');
  assert.deepEqual([...atRoot(Effect.flatMap(CardDoor, (door) => door.tries.list()))], [['kept', kept]]);
});
