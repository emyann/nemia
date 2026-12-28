/**
 * One broken run does not stop the others, as one story on the stage (`story.ts`): a store holding a run whose task journal holds an
 * entry no runtime wrote — its current try's, its check's or an earlier try's — a run that froze no workflow and whose folder says no
 * `place:` or is gone, a run whose frozen steps do not read (the `steps.json` its record names by digest is missing), and a record that
 * is not JSON, beside runs whose tasks and folders read. The tick leaves each broken run unjudged,
 * out of the feed's `removed`, counted in flight and said once, while every other run is filed; `nemia tick`, `nemia get runs`, `nemia
 * decide`, the board, a pause and `nemia up` each go on; mended, the next pass reads the run and it goes on, nothing remembered.
 *
 * Told on the engine's stand-in, which models each break as the runtime answers it: a task whose journal does not read is refused by
 * `view` with the runtime's `JournalError`, left out of `list`'s views and named in its `unreadable`, and said by the runtime's own pass
 * (`TickReport.unreadable`), as `plainEngine` over a journal holding a miswritten entry answers. What the runtime says of the entry
 * itself is the runtime's to test. The folders and the torn record are files, as they are on a store.
 *
 * The test's store is its own, at `ROOT`, given as `ENV`. `WF_MAX_CONCURRENT` admits sessions enough for every run, and no cap is set on
 * runs but in the checkpoint that counts the slots, which sets it on `ENV` for its own scope.
 */
import { plantRun, runRecord, runText } from '../testing.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { JournalError } from 'agent-runtime';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { retryRun, runWith, startRun, tickRun } from '../src/runner.ts';
import { decisionRead } from '../src/decide/decision.verb.ts';

import { slotsRead } from '../src/cap/slots-read.verb.ts';
import { REMOVED } from '../src/feed/feed.ts';
import { putPause, resumePause } from '../src/pause/pause.store.ts';
import { judgedNow } from '../src/summary/summary.verb.ts';
import { workflowsOf } from '../src/summary/reads.verb.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import type { RunsListed } from '../src/list/list.ts';
import { typed } from './typed.ts';
import { readFeed } from './feed-sync.ts';

const ROOT = scratch('wf-broken-runs-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Record<string, string | undefined> = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_MAX_CONCURRENT: '10',
  WF_VERIFY_REST: '1',
  WF_MAX_RUNS: undefined,
};
const stage = staged({ runWith, main, engineOf, env: ENV });

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const PLACED = '---\nkind: step\nplace: git\nharness: codex\n---\nwork it\n';
const FOLDER = path.join(ROOT, 'wf-placed');
fs.mkdirSync(FOLDER);
fs.writeFileSync(path.join(FOLDER, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(FOLDER, 'work.md'), PLACED);
const CHECKED = path.join(ROOT, 'wf-checked');
fs.mkdirSync(CHECKED);
fs.writeFileSync(path.join(CHECKED, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(CHECKED, 'work.md'), '---\nkind: step\nplace: git\nharness: codex\ncheck: npm test\n---\nwork it\n');
/** A folder whose one step says no `place:`, as the folders of the runs started before a workflow was frozen on the record say. */
const UNPLACED = path.join(ROOT, 'wf-unplaced');
fs.mkdirSync(UNPLACED);
fs.writeFileSync(path.join(UNPLACED, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(UNPLACED, 'work.md'), '---\nkind: step\nharness: codex\n---\nwork it\n');
const REPO = path.join(ROOT, 'repo');
fs.mkdirSync(REPO);

/** Each task whose journal does not read, and the runtime's words for why. */
const spoiled = new Map<string, string>();
const spoil = (taskId: string) =>
  spoiled.set(taskId, `${taskId}'s journal, entry 6 is a \`measured\` event, and its \`usage.responses\` is "three"`);

/**
 * The stage's engine as the runtime answers a store holding a spoiled journal: its pass says each such task, `view` refuses it with a
 * `JournalError`, and `list` leaves it out of its views and names it unreadable. Its own pass admits and starts nothing.
 */
const broken = () => {
  const b = stage.board();
  const { view, list } = b.e;
  Object.assign(b.e, {
    tallied: undefined,
    tick: () => Effect.succeed({ tasks: 0, actions: [], running: {}, views: [], unreadable: [...spoiled.values()] }),
    view: (taskId: string) => {
      const why = spoiled.get(taskId);
      return why === undefined ? view(taskId) : Effect.fail(new JournalError({ taskId, message: why }));
    },
    list: (...args: Parameters<typeof list>) =>
      Effect.map(list(...args), (read) => ({
        views: read.views.filter((v) => !spoiled.has(v.id)),
        unreadable: [
          ...read.unreadable,
          ...read.views.filter((v) => spoiled.has(v.id)).map((v) => ({ taskId: v.id, why: spoiled.get(v.id)! })),
        ],
      })),
  });
  return { b, e: b.e };
};

const started = (brief: string, dir = FOLDER, more: { after?: string[]; isolate?: boolean } = {}) =>
  stage.runPlaced(startRun({ brief, repo: REPO, workflowDir: dir, isolate: false, ...more }));

/** The run's record as an early tick wrote it: no workflow frozen on it, its steps read off `dir` on every pass. */
const unfrozen = (id: string, dir: string) => {
  const { stepsFiles: _, ...record } = JSON.parse(runText(ROOT, id) ?? '') as Record<string, unknown>;
  plantRun(ROOT, id, `${JSON.stringify({ ...record, workflowDir: dir }, null, 2)}\n`);
};

/** A digest of steps no frozen folder holds: the `steps.json` a record names is missing. */
const MISSING = 'f'.repeat(64);
/** The run's record pointed at frozen steps that are not there, as a record a release's conversion missed reads. */
const lost = (id: string) => {
  const record = JSON.parse(runText(ROOT, id) ?? '') as Record<string, unknown>;
  plantRun(ROOT, id, `${JSON.stringify({ ...record, stepsFiles: MISSING }, null, 2)}\n`);
};

const LOST_OUT = (id: string) =>
  `${id} is not advanced while its steps do not read: run ${id}: the steps it froze at nemia start, ${MISSING}, do not read`;
const LEFT_OUT = (id: string) => `${id} is not advanced while its steps do not read: run ${id}: it froze no workflow`;
const JOURNAL_OUT = (id: string) => `${id} is not advanced while a task it reads is unreadable: `;

/** What `nemia argv` printed, a line each, and what it threw, over `engine`. */
const printedBy = async (t: unknown, argv: string[], engine: Parameters<typeof stage.main>[1]) => {
  const out: string[] = [];
  const err: string[] = [];
  const log = vi.spyOn(console, 'log');
  const error = vi.spyOn(console, 'error');
  let threw: unknown;
  try {
    await stage.main(argv, engine);
  } catch (caught) {
    threw = caught;
  } finally {
    out.push(...log.mock.calls.flatMap((a) => a.map(String).join(' ').split('\n')));
    log.mockRestore();
    err.push(...error.mock.calls.flatMap((a) => [a.map(String).join(' ')]));
    error.mockRestore();
  }
  return { out, err, threw };
};

/** What `nemia get runs` reads of `id` among `listed`: its listing, or why nobody judged it. */
const listingOf = (listed: RunsListed, id: string) => {
  const one = listed.runs.find((r) => r.run.id === id);
  assert.ok(one, `nemia get runs lists ${id}: ${listed.runs.map((r) => r.run.id).join(', ')}`);
  return one.listed;
};

/** Why nobody judged the run `listed` lists, or undefined where it was judged. */
const unreadableOf = (listed: RunsListed['runs'][number]['listed']) => ('said' in listed ? listed.said : undefined);

/** Whether the feed says `id` was removed. */
const saidRemoved = (id: string) => readFeed(ROOT).lines.some((l) => 'run' in l && l.run === id && l.word === REMOVED);

describe('one broken run does not stop the others: each left out and said once, the others filed, and mended, it goes on', () => {
  let b!: import('./story.ts').Board;
  let e!: import('agent-runtime').EngineShape;
  beforeAll(() => {
    const t = teardowns();
    ({ b, e } = broken());
    stage.place().world.repository(REPO, {});
    return t.end;
  });
  const s = story(test);
  const pass = () => stage.runWith(e, tickRun({ repo: ROOT }));
  const lsOf = async (...argv: string[]) => (await typed(['ls', ...argv], e, undefined, stage.place().place, ENV)) as RunsListed;
  const runs: Record<'journal' | 'gone' | 'unplaced' | 'checked' | 'tried' | 'waiting' | 'lost' | 'good', string> = {
    journal: '',
    lost: '',
    gone: '',
    unplaced: '',
    checked: '',
    tried: '',
    waiting: '',
    good: '',
  };
  s.test('every run is at work before anything breaks, but the one whose unfrozen folder says no `place:`', async () => {
    runs.journal = (await started('the journal spoiled')).id;
    runs.gone = (await started('the folder taken away')).id;
    unfrozen(runs.gone, path.join(ROOT, 'no-such-folder'));
    runs.checked = (await started('the check spoiled', CHECKED, { isolate: true })).id;
    runs.tried = (await started('the earlier try spoiled')).id;
    runs.unplaced = (await started('the unfrozen one')).id;
    unfrozen(runs.unplaced, UNPLACED);
    runs.waiting = (await started('waits on the check', FOLDER, { after: [runs.checked] })).id;

    const first = await pass();
    for (const id of [runs.journal, runs.checked, runs.tried])
      assert.deepEqual(first.runs.find((a) => a.run.id === id)?.filed, ['work'], `${id} filed its step`);
    assert.equal(
      first.runs.find((a) => a.run.id === runs.unplaced),
      undefined,
      'the unfrozen run is not judged',
    );
    const said = first.unreadable?.filter((w) => w.startsWith(LEFT_OUT(runs.unplaced))) ?? [];
    assert.equal(said.length, 1, JSON.stringify(first.unreadable));
    assert.match(said[0], /work: says no `place:`/);
    assert.match(said[0], new RegExp(`or nemia delete runs/${runs.unplaced}\\.$`));
    assert.equal(runRecord(ROOT, runs.unplaced).steps.work?.taskId ?? null, null, 'nothing of it filed');

    b.settle(`${runs.checked}-work`, 'succeeded', SIGNED);
    b.settle(`${runs.tried}-work`, 'failed');
    await pass();
    await stage.runWith(e, retryRun(runs.tried, 'work', { mode: 'fresh' }));
    await pass();
    const check = runRecord(ROOT, runs.checked).steps.work.check?.taskId;
    assert.ok(check, 'the checked run filed its check');
    assert.equal(runRecord(ROOT, runs.tried).steps.work.tries?.length, 1, 'the retried run holds an earlier try');
  });
  s.test(
    'a journal no runtime wrote, a folder gone, frozen steps lost and a torn record leave their runs out, each said once, while a run beside them files',
    async () => {
      spoil(runRecord(ROOT, runs.journal).steps.work.taskId!);
      spoil(runRecord(ROOT, runs.checked).steps.work.check!.taskId);
      spoil(runRecord(ROOT, runs.tried).steps.work.tries![0].taskId!);
      plantRun(ROOT, 'torn', '{ "id": "torn", "repo"');
      runs.lost = (await started('the steps lost')).id;
      lost(runs.lost);
      runs.good = (await started('the good one')).id;

      const stderr = vi.spyOn(process.stderr, 'write');
      let written: string[] = [];
      const now = await pass().finally(() => {
        written = stderr.mock.calls.flatMap(([line]) => [String(line)]);
        stderr.mockRestore();
      });
      const wrote = () => written;

      assert.deepEqual(now.runs.find((a) => a.run.id === runs.good)?.filed, ['work'], 'the good run filed its step');
      for (const id of [runs.journal, runs.gone, runs.unplaced, runs.lost])
        assert.equal(
          now.runs.find((a) => a.run.id === id),
          undefined,
          `${id} is not judged`,
        );
      const journal = spoiled.get(runRecord(ROOT, runs.journal).steps.work.taskId!)!;
      assert.ok(
        now.unreadable?.some((w) => w.startsWith(`${JOURNAL_OUT(runs.journal)}${journal}`)),
        JSON.stringify(now.unreadable),
      );
      assert.equal(
        now.unreadable?.filter((w) => w.includes(journal)).length,
        1,
        `said once, by the run: ${JSON.stringify(now.unreadable)}`,
      );
      assert.ok(
        now.unreadable?.some((w) => w.startsWith(LEFT_OUT(runs.gone)) && w.includes('no workflow folder at')),
        JSON.stringify(now.unreadable),
      );
      assert.equal(
        now.unreadable?.filter((w) => w.startsWith(LOST_OUT(runs.lost))).length,
        1,
        `said once, naming the digest it lost: ${JSON.stringify(now.unreadable)}`,
      );
      assert.equal(wrote().filter((l) => l.startsWith('left out: run torn: its record, ')).length, 1, wrote().join(''));
      for (const id of [runs.journal, runs.gone, runs.unplaced, runs.lost])
        assert.equal(saidRemoved(id), false, `the feed does not say ${id} removed`);
    },
  );
  s.test('`nemia tick` says each run left out on stderr, lists the others, and fails nothing', async (c) => {
    const { out, err, threw } = await printedBy(c, ['tick'], e);
    assert.equal(threw, undefined);
    assert.ok(
      err.some((l) => l.startsWith(`left out: ${LEFT_OUT(runs.unplaced)}`)),
      err.join('\n'),
    );
    assert.ok(
      err.some((l) => l.startsWith(`left out: ${JOURNAL_OUT(runs.journal)}`)),
      err.join('\n'),
    );
    assert.ok(
      out.some((l) => l.startsWith(`${runs.good}  `)),
      out.join('\n'),
    );
  });
  s.test('`nemia get runs` says each broken run unreadable, on the step whose task does not read, and lists every other run', async () => {
    const lines = await lsOf();
    for (const [id, task] of [
      [runs.checked, runRecord(ROOT, runs.checked).steps.work.check!.taskId],
      [runs.tried, runRecord(ROOT, runs.tried).steps.work.tries![0].taskId!],
    ]) {
      const listed = listingOf(lines, id);
      const said = unreadableOf(listed);
      assert.ok(
        said?.startsWith(`${id}'s record reads, but the journal of its task ${task} does not: ${spoiled.get(task)}`),
        JSON.stringify(listed),
      );
      assert.ok(said?.includes('So nemia get runs does not judge the run, and the tick does not advance it'), said);
      assert.equal(listed.steps.find((step) => step.name === 'work')?.message, 'unreadable', JSON.stringify(listed));
    }
    const waiting = unreadableOf(listingOf(lines, runs.waiting));
    assert.ok(waiting?.startsWith(`${runs.waiting}'s record reads, but the journal of a task of a run it waits on does not: `), waiting);
    for (const id of [runs.unplaced, runs.gone, runs.lost])
      assert.ok(unreadableOf(listingOf(lines, id))?.startsWith(`${id}'s steps do not read, so nemia get runs does not judge the run`));
    assert.ok(unreadableOf(listingOf(lines, runs.lost))?.includes(MISSING));
    assert.doesNotMatch(JSON.stringify(listingOf(lines, runs.good)), /unreadable/);

    const one = await lsOf(runs.tried);
    assert.ok(
      unreadableOf(listingOf(one, runs.tried))?.startsWith(`${runs.tried}'s record reads, but the journal of its task `),
      JSON.stringify(one.runs),
    );
  });
  s.test("the decision of a broken run is unjudged in the list's words, and a run whose tasks read is decided", async () => {
    const listed = await lsOf();
    for (const id of [runs.checked, runs.tried]) {
      const read = await stage.runWith(e, decisionRead(id));
      assert.ok('unjudged' in read, JSON.stringify(read));
      assert.equal(
        read.saidBy('nemia decide'),
        unreadableOf(listingOf(listed, id))?.replace('So nemia get runs does not', 'So nemia decide does not'),
      );
    }
    const good = await stage.runWith(e, decisionRead(runs.good));
    assert.ok(!('unjudged' in good), JSON.stringify(good));
    assert.deepEqual([good.run.id, good.run.brief], [runs.good, 'the good one']);
  });
  s.test("the board answers an unfrozen run unjudged and running, in the folder's words alone, its steps off its record", async () => {
    const [one] = await stage.runWith(e, judgedNow(e, ROOT, [runRecord(ROOT, runs.unplaced)]));
    assert.equal(one.status, 'running');
    assert.ok(
      one.unreadable?.startsWith(`${runs.unplaced}'s steps do not read, so the board does not judge the run`),
      one.unreadable ?? '',
    );
    assert.match(one.unreadable ?? '', /work: says no `place:`/);
    assert.deepEqual(
      one.steps.map((step) => step.name),
      ['work'],
    );

    const run = runRecord(ROOT, runs.unplaced);
    const loaded = (() => {
      try {
        loadWorkflows(UNPLACED, { repo: run.repo, home: ROOT });
        return 'it loaded';
      } catch (err) {
        return (err as Error).message;
      }
    })();
    assert.deepEqual(Effect.runSync(workflowsOf(run, ROOT)), {
      steps: null,
      warning: `The workflow folder ${UNPLACED} no longer reads as a workflow: ${/[.!?]$/.test(loaded) ? loaded : `${loaded}.`}`,
    });
    const gone = path.join(ROOT, 'no-such-folder');
    assert.deepEqual(Effect.runSync(workflowsOf({ ...run, workflowDir: gone }, ROOT)), {
      steps: null,
      warning: `The workflow folder ${gone} is gone.`,
    });
  });
  s.test('the cap counts a broken run in flight, as the pass does', async (c) => {
    ENV.WF_MAX_RUNS = '20';
    c.onTestFinished(() => {
      ENV.WF_MAX_RUNS = undefined;
    });

    await pass();
    const slots = await stage.runWith(e, slotsRead());
    for (const id of [runs.unplaced, runs.journal, runs.lost])
      assert.ok(slots.inFlight?.includes(id), `${id}: ${JSON.stringify(slots.inFlight)}`);
  });
  s.test(
    'under a pause, a pass and `nemia get runs` over a run at work whose folder stops loading finish, its finishing tasks read without it',
    async (c) => {
      putPause(ROOT, { why: 'a test pauses', by: 'ann' });
      c.onTestFinished(() => {
        resumePause(ROOT);
      });
      const paused = await pass();
      assert.ok(paused.pause, 'the pass read the pause');
      assert.ok(
        paused.unreadable?.some((w) => w.startsWith(LEFT_OUT(runs.gone))),
        JSON.stringify(paused.unreadable),
      );
      assert.ok(!paused.pause.finishing.some((f) => f.run === runs.gone));
      const listed = await lsOf();
      assert.ok(unreadableOf(listingOf(listed, runs.gone))?.startsWith(`${runs.gone}'s steps do not read`), JSON.stringify(listed.runs));
    },
  );
  s.test('`nemia up` over the broken runs ends no daemon: it passes again and again, and says each once', async (c) => {
    const STOP = new Error('the test stops the daemon');
    let ticks = 0;
    const counted = Object.assign(
      { ...e },
      {
        tick: () =>
          ++ticks > 3
            ? Effect.die(STOP)
            : Effect.map(e.tick(), (report) => ({
                ...report,
                views: [{ id: 'at-work', phase: 'running', state: { attempts: [] } }] as unknown as typeof report.views,
              })),
      },
    );
    const { out, err, threw } = await printedBy(c, ['up', '1'], counted);
    assert.equal(threw, STOP, `the daemon ended of what stopped it, after three passes: ${String(threw)}`);
    const all = [...out, ...err];
    assert.equal(all.filter((l) => l.includes(`left out: ${LEFT_OUT(runs.unplaced)}`)).length, 1, all.join('\n'));
    assert.equal(all.filter((l) => l.includes(`left out: ${JOURNAL_OUT(runs.journal)}`)).length, 1, all.join('\n'));
    assert.equal(all.filter((l) => l.includes(`left out: ${LOST_OUT(runs.lost)}`)).length, 1, all.join('\n'));
  });
  s.test('mended, each run goes on at the next pass, with nothing remembered', async () => {
    fs.writeFileSync(path.join(UNPLACED, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    fs.writeFileSync(path.join(UNPLACED, 'work.md'), PLACED);
    spoiled.delete(runRecord(ROOT, runs.journal).steps.work.taskId!);
    const mended = await pass();
    assert.deepEqual(mended.runs.find((a) => a.run.id === runs.unplaced)?.filed, ['work']);
    assert.ok(
      mended.runs.some((a) => a.run.id === runs.journal),
      'the run whose journal reads again is judged',
    );
    assert.ok(
      !mended.unreadable?.some((w) => w.startsWith(LEFT_OUT(runs.unplaced)) || w.startsWith(JOURNAL_OUT(runs.journal))),
      JSON.stringify(mended.unreadable),
    );
  });
  s.test(
    "an unfrozen run whose step names an agent only its repository's, or only the store's, agents hold is read with its places, and filed",
    async () => {
      const repoOwn = path.join(ROOT, 'wf-repo-agent');
      fs.mkdirSync(repoOwn);
      fs.writeFileSync(path.join(repoOwn, 'work.md'), '---\nkind: step\nplace: git\nagent: repo-only\n---\nwork it\n');
      fs.mkdirSync(path.join(REPO, '.claude', 'agents'), { recursive: true });
      fs.writeFileSync(path.join(REPO, '.claude', 'agents', 'repo-only.md'), '---\nharness: codex\n---\nYou work.\n');
      assert.throws(() => loadWorkflows(repoOwn), 'nothing beside the folder holds the agent');
      const storeOwn = path.join(ROOT, 'wf-store-agent');
      fs.mkdirSync(storeOwn);
      fs.writeFileSync(path.join(storeOwn, 'work.md'), '---\nkind: step\nplace: git\nagent: store-only\n---\nwork it\n');
      fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
      fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'store-only.md'), '---\nharness: codex\n---\nYou work.\n');
      assert.throws(() => loadWorkflows(storeOwn, { repo: REPO }), 'the store alone holds the agent');
      const ids = [(await started('the agent is the repository own')).id, (await started('the agent is the store own')).id];
      unfrozen(ids[0], repoOwn);
      unfrozen(ids[1], storeOwn);

      const now = await pass();
      for (const id of ids) {
        assert.ok(!now.unreadable?.some((w) => w.startsWith(LEFT_OUT(id))), JSON.stringify(now.unreadable));
        assert.deepEqual(now.runs.find((a) => a.run.id === id)?.filed, ['work']);
      }
    },
  );
});
