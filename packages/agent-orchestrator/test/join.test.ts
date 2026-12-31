/**
 * A join (`kind: join`) waits for the runs a split started: idle, holding no slot, it says how many parts are done, asks a person about a
 * part that is stopped, only names one that asks for itself, and hands each part's last closeout to the step after it. Judged afresh from
 * the parts on every pass until it passed, and never undone after. Each story one test on the stage (`story.ts`).
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { emptyRuns, plantCard, rewriteRun, runRecord, runsNow } from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged, story } from './story.ts';
import { approveRun, cancelRun, forgetRun, RELEASE, retryRun, runWith, startFromInbox, tickRun } from '../src/runner.ts';
import { artifactsDir } from '../src/store-files/paths.store.ts';
import { INBOX_RESEND } from '../src/inbox/commands.verb.ts';
import { cardsListed } from './cards-listed.ts';
import { argvOf, linesOf } from './assessed.ts';
import { decisionOn } from './screens.ts';
import { readFeed } from './feed-sync.ts';
import { hold, unhold } from '../src/wait/wait.verb.ts';
import { joinCountWords, type StatusDetails } from 'objects';
import { joinCount } from '../src/joined/joined.ts';
import { joinsMoved } from '../src/joined/joined.verb.ts';
import { SENT_NONE } from '../src/route/routed/index.ts';
import { WorkflowError } from '../src/workflow.ts';
import { loadWorkflows } from '../src/workflows/workflows.store.ts';
import { runStatusesHeld } from '../src/run-status/run-status.store.ts';
import { RunDoor } from '../src/runs/runs.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { reconciled } from '../src/tick/reconcile.verb.ts';
import { freshWorkingSet } from '../src/tick/working-set.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { told } from './typed.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-join-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = {
  ...process.env,
  WF_ROOT: ROOT,
  WF_DEFAULT_FACTORY_STARTS: '1',
  WF_VERIFY_REST: '1',
  WF_MAX_CONCURRENT: undefined,
  WF_MAX_RUNS: '1',
};
process.env.NEMIA_DAEMON_START = 'off';
const stage = staged({ runWith, main: told, engineOf, env: ENV });
const files = runsNow(ROOT);

const SCHEMA = JSON.stringify({
  type: 'object',
  properties: { parts: { 'x-shape': 'parts', description: 'The parts to start.' } },
  required: ['parts'],
  additionalProperties: false,
});

/** Files written into a new folder under `into`, or into `into` itself where it is named. */
const written = (dir: string, texts: Readonly<Record<string, string>>) => {
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(texts)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

const HEAD = '---\ndescription: A test workflow.\n---\n';

/** plan, then the split `ship`, then `gather`, the join, then `judge`. */
const folder = (dir = fs.mkdtempSync(path.join(ROOT, 'wf-')), judge = '') =>
  written(dir, {
    'WORKFLOW.md': HEAD,
    'plan.md': '---\nkind: step\nplace: git\nproduces: plan\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': SCHEMA,
    'ship.md': '---\nkind: workflow\nplace: git\nworkflow: deliver\nforEach: plan.parts\n---\nsend each on\n',
    'gather.md': '---\nkind: join\nafter: ship\n---\n',
    'judge.md': `---\nkind: step\nplace: git\nafter: gather\n${judge}---\njudge the whole\n`,
  });

/** The card every run of a story is started from, all of whose work is that run and the runs of its parts. */
const CARD = 'cut-it-k2q9';

const part = (name: string) => ({ name, title: `area: ${name} part`, brief: `Do the ${name} part.`, after: [] });
const THREE = [part('first'), part('second'), part('third')];

/** One pass of the tick over every run, the engine's own tick reporting nothing. */
const tick = (workingSet?: ReturnType<typeof freshWorkingSet>) => {
  const { e } = stage.board();
  const quiet = { tasks: 0, actions: 0, running: {}, views: [], refused: [], unreadable: [], unobserved: [] };
  return stage.runWith(
    Object.assign(e, { tick: () => Effect.succeed(quiet) as never, tallied: undefined }),
    tickRun({ repo: ROOT, ...(workingSet ? { workingSet } : {}) }),
  );
};

/** The daemon stopped and started again: the next pass reads everything afresh, holding nothing the last one kept. */
const restarted = () => tick(freshWorkingSet());

const signed = (summary: string, more: object = {}) => ({ outcome: 'done', summary, artifacts: [], needs: null, ...more });

/**
 * A run in an empty store, started from the card `CARD`, whose split started a run for each of `parts`, each of whose steps carries the
 * `keys` and whose workflow holds `more` files, the step after the join carrying the keys `judge`; its id.
 */
const split = async (parts: readonly ReturnType<typeof part>[], keys = '', more: Readonly<Record<string, string>> = {}, judge = '') => {
  emptyRuns(ROOT);
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'a.txt': 'one\n' });
  written(path.join(repo, 'workflows', 'deliver'), {
    'WORKFLOW.md': HEAD,
    'implement.md': `---\nkind: step\nplace: git\n${keys}---\nbuild it\n`,
    ...more,
  });
  folder(path.join(repo, 'workflows', 'cut'), judge);
  plantCard(ROOT, CARD, '---\nworkflow: cut\n---\nCut it.\n');
  const { run } = await stage.runPlaced(startFromInbox({ name: CARD, callerRepo: repo }));
  await tick();
  stage.board().settle(`${run.id}-plan`, 'succeeded', signed('planned', { parts }));
  await tick();
  await tick();
  return run.id;
};

/** The run the split of `id` started for its part `name`. */
const partRun = (id: string, name: string) => {
  const sent = runRecord(ROOT, id).steps.ship?.sent;
  assert.ok(sent && 'runs' in sent);
  const own = sent.runs.find((r) => r.part === name);
  assert.ok(own, `the split started a run for ${name}`);
  return own.run;
};

/** Bring the part's session to its end: passes until the cap let its step be filed, then its engine's word. */
const end = async (id: string, name: string, how: 'succeeded' | 'failed') => {
  const run = partRun(id, name);
  for (let n = 0; n < 4 && !runRecord(ROOT, run).steps.implement?.taskId; n++) await tick();
  stage.board().settle(`${run}-implement`, how, how === 'succeeded' ? signed(`${name} is built`) : undefined);
  await tick();
  await tick();
  return run;
};

/** The status the store serves of a run. */
const served = async (id: string) => {
  const held = await stage.runWith(stage.board().e, runStatusesHeld([id]));
  const status = held.get(id)?.record.status;
  assert.ok(status, `${id} has a status`);
  return status;
};

const rowOf = async (id: string, step: string) => (await served(id)).steps?.find((s) => s.name === step);

const briefOf = (task: string) => {
  const spec = stage
    .board()
    .specs.filter((s) => s.id === task)
    .at(-1);
  assert.ok(spec, `${task} is filed`);
  return spec.brief;
};

/** The story's card as it is listed: its state, and the runs it sends its reader to. */
const card = async () => {
  const { cards } = await stage.runWith(stage.board().e, cardsListed(['--all']));
  const own = cards.find((c) => c.name === CARD);
  assert.ok(own, 'the card is listed');
  return { state: own.state, asks: own.asks };
};

/** What the join `gather` of `id` serves of its part `name`. */
const partOf = async (id: string, name: string) => {
  const own = (await rowOf(id, 'gather'))?.join?.parts.find((p) => p.part === name);
  assert.ok(own, `${name} is served`);
  return own;
};

/** Send the fix the join `gather` of `id` serves of its part `name` whose command is `line`, as it is served. */
const press = async (id: string, name: string, line: string) => stage.main(argvOf((await partOf(id, name)).blocker, line));

/** What a retry of the join itself is refused with: its cause, and the command of each way out. */
const joinRetried = (id: string) =>
  stage.runWith(stage.board().e, retryRun(id, 'gather', { mode: 'fresh' })).then(
    () => assert.fail('a join is tried again'),
    (err: { details?: StatusDetails }) => ({
      cause: err.details?.causes?.[0]?.reason,
      lines: (err.details?.remedies ?? []).flatMap((one) => ('acts' in one ? one.acts.map((act) => act.line) : [])),
    }),
  );

const release = (id: string) => stage.runWith(stage.board().e, RELEASE.handler({ runId: id }));

describe('a split of three parts, joined', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split(THREE);
    return t.end;
  });
  const s = story(test);
  s.test('the run waits on its parts, none done, and nothing of the join is filed or cut', async () => {
    const status = await served(id);
    assert.equal(status.state, 'onParts');
    assert.deepEqual([status.reason, status.on], ['Waiting', 'parts']);
    assert.equal(status.joining?.words, '0 of 3 done');
    assert.deepEqual(status.waitingOnYou, []);
    const { taskId, workspace, branch } = runRecord(ROOT, id).steps.gather ?? {};
    assert.deepEqual([taskId, workspace, branch], [null, undefined, undefined]);
  });
  s.test('idle, it takes no run slot: with room for one run, a part is at work', () => {
    const atWork = THREE.filter((p) => runRecord(ROOT, partRun(id, p.name)).steps.implement?.taskId);
    assert.equal(atWork.length, 1);
  });
  s.test('each part that succeeds is counted, and the step after waits for the last', async () => {
    await end(id, 'first', 'succeeded');
    assert.equal((await served(id)).joining?.words, '1 of 3 done');
    await end(id, 'second', 'succeeded');
    assert.equal(runRecord(ROOT, id).steps.judge?.taskId ?? null, null);
    await end(id, 'third', 'succeeded');
    const join = (await rowOf(id, 'gather'))?.join;
    assert.deepEqual([join?.done, join?.of, join?.words], [3, 3, '3 of 3 done']);
    assert.ok(join?.passedAt);
  });
  s.test('the step after is handed the three conclusions, by part, and works on the work before the split', () => {
    const brief = briefOf(`${id}-judge`);
    assert.ok(brief.includes('## From join gather'));
    for (const { name } of THREE) {
      assert.ok(brief.includes(`- ${name} (${partRun(id, name)}): done`), `${name} is said done`);
      assert.ok(brief.includes(`${name} is built`), `${name}'s conclusion is handed`);
    }
    const { steps } = runRecord(ROOT, id);
    assert.equal(steps.judge?.branch, steps.plan?.branch);
  });
  s.test('a part forgotten afterwards undoes nothing: a new try of the step after is told the same', async () => {
    stage.board().settle(`${id}-judge`, 'failed');
    await tick();
    const gone = partRun(id, 'second');
    assert.equal((await stage.runWith(stage.board().e, forgetRun(gone))).kind, 'forgotten');
    await stage.runWith(stage.board().e, retryRun(id, 'judge', { mode: 'fresh' }));
    await tick();
    const again = runRecord(ROOT, id).steps.judge?.taskId;
    assert.ok(again && again !== `${id}-judge`, 'a second try is filed');
    const brief = briefOf(again);
    for (const { name } of THREE) assert.ok(brief.includes(`${name} is built`), `${name}'s conclusion is handed again`);
  });
  s.test('no part was started twice, and the run ends well once its last step does', async () => {
    assert.equal(files.runs.list().filter((r) => r.startedBy?.run === id).length, 2);
    stage.board().settle(runRecord(ROOT, id).steps.judge?.taskId ?? '', 'succeeded', signed('the whole holds'));
    await tick();
    const status = await served(id);
    assert.deepEqual([status.state, status.phase], ['finished', 'succeeded']);
  });
});

for (const { how, said, reason, retries } of [
  { how: 'failed', said: 'its run failed', reason: 'RunFailed', retries: ['implement'] },
  { how: 'called off', said: 'its run was called off', reason: 'RunCancelled', retries: [] },
]) {
  describe(`a part whose run ${how} stops the join until a person releases it`, () => {
    let id!: string;
    let stopped!: string;
    beforeAll(async () => {
      const t = teardowns();
      id = await split(THREE);
      stopped = partRun(id, 'first');
      if (how === 'failed') await end(id, 'first', 'failed');
      else {
        await stage.runWith(stage.board().e, cancelRun(stopped));
        stage.board().settle(`${stopped}-implement`, 'stopped');
      }
      await tick();
      await tick();
      return t.end;
    });
    const s = story(test);
    s.test('the join and the run wait on the person, naming the part, with a fix for each way on that works', async () => {
      const status = await served(id);
      assert.equal(status.state, 'waiting');
      assert.deepEqual([status.phase, status.reason], ['waiting', 'AwaitingPart']);
      assert.deepEqual(
        await card(),
        { state: 'waiting', asks: [{ run: stopped, part: 'first' }] },
        'its card names the part, not the parent',
      );
      assert.equal((await partOf(id, 'first')).needsYou, true);
      assert.deepEqual(status.waitingOnYou, ['gather']);
      const [words = ''] = status.waitingOnYouWords ?? [];
      assert.ok(words.includes('first') && words.includes(stopped), words);
      assert.doesNotMatch(words, /nemia /);
      assert.deepEqual(status.joining?.stopped, [stopped]);
      const { blocker } = await partOf(id, 'first');
      assert.equal(blocker?.reason, reason);
      assert.deepEqual(linesOf(blocker), [
        ...retries.map((step) => `nemia retry ${stopped} ${step}`),
        `nemia release ${stopped}`,
        `nemia cancel ${id}`,
      ]);
      const { decision } = await decisionOn(stage, id);
      assert.deepEqual('blockers' in decision && decision.blockers, [{ step: 'gather', part: 'first', blocker }]);
    });
    s.test('its line of the feed says why, with the first fix by its name', () => {
      const line = readFeed(ROOT)
        .lines.filter((l) => 'step' in l && l.run === id && l.step === 'gather')
        .at(-1);
      assert.deepEqual(
        line?.blockers?.map((b) => [b.reason, b.remedy]),
        [[reason, retries.length ? 'Try the failed run again' : 'Go on without it']],
      );
    });
    s.test(
      'REFUSED: the join itself is not tried again, and the refusal names a retry only where the part takes one, by its step',
      async () => {
        assert.deepEqual(await joinRetried(id), {
          cause: 'FieldValueNotSupported',
          lines: retries.map((step) => `nemia retry ${stopped} ${step}`),
        });
      },
    );
    s.test('released by its fix, it goes on once the others are done, and the step after is told how that part ended', async () => {
      await press(id, 'first', `nemia release ${stopped}`);
      await tick();
      await end(id, 'second', 'succeeded');
      const { needsYou, standing } = await partOf(id, 'first');
      assert.deepEqual([needsYou, standing], [false, 'released']);
      assert.deepEqual((await card()).asks, []);
      assert.equal((await served(id)).state, 'onParts');
      await end(id, 'third', 'succeeded');
      assert.equal((await rowOf(id, 'gather'))?.message, '2 of 3 done, 1 released');
      assert.ok(briefOf(`${id}-judge`).includes(`- first (${stopped}): released by a person: ${said}`));
    });
  });
}

describe('a part that failed is tried again by the fix its join serves', () => {
  let id!: string;
  let failed!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split(THREE);
    failed = await end(id, 'first', 'failed');
    await tick();
    return t.end;
  });
  const s = story(test);
  const retry = () => `nemia retry ${failed} implement`;
  const offered = async () => {
    const { blocker } = await partOf(id, 'first');
    assert.ok(blocker);
    return linesOf(blocker);
  };
  s.test('held by a person, it is stopped no more: the join offers no fix of it, whose retry would be refused', async () => {
    assert.ok((await offered()).includes(retry()));
    await stage.runWith(stage.board().e, hold(failed, []));
    await tick();
    await tick();
    assert.equal((await partOf(id, 'first')).blocker, undefined);
    await assert.rejects(stage.runWith(stage.board().e, retryRun(failed, 'implement', { mode: 'continue' })));
  });
  s.test('no longer held, its retry is offered again and taken, and the join counts it once it succeeds', async () => {
    await stage.runWith(stage.board().e, unhold(failed));
    await tick();
    await tick();
    await press(id, 'first', retry());
    await tick();
    const again = runRecord(ROOT, failed).steps.implement?.taskId ?? '';
    assert.notEqual(again, `${failed}-implement`);
    await tick();
    assert.equal((await partOf(id, 'first')).blocker, undefined);
    stage.board().settle(again, 'succeeded', signed('first is built'));
    await tick();
    await tick();
    assert.equal((await served(id)).joining?.words, '1 of 3 done');
  });
});

describe('a run cancelled while a part of it is stopped', () => {
  let id!: string;
  let failed!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split(THREE);
    failed = await end(id, 'first', 'failed');
    await tick();
    await press(id, 'first', `nemia cancel ${id}`);
    await stage.runWith(stage.board().e, retryRun(failed, 'implement', { mode: 'fresh' }));
    await tick();
    return t.end;
  });
  test('REFUSED: its join is not tried again since the run is cancelled, with no retry of the part, which would be refused by now', async () => {
    await assert.rejects(stage.runWith(stage.board().e, retryRun(failed, 'implement', { mode: 'fresh' })));
    assert.deepEqual(await joinRetried(id), { cause: 'RunCancelled', lines: [] });
  });
});

for (const { asks, ended, keys, settle, passes } of [
  {
    asks: 'at its own gate',
    ended: 'its run had not ended',
    keys: 'gate: true\n',
    settle: (run: string) => [`${run}-implement`, 'succeeded'] as const,
    passes: async (run: string) => void (await stage.runWith(stage.board().e, approveRun(run, 'implement'))),
  },
  {
    asks: 'its check refused',
    ended: 'its run failed',
    keys: 'check: npm test\n',
    settle: (run: string) => [`${run}-implement-check`, 'failed'] as const,
    passes: async (run: string) => stage.board().settle(`${run}-implement-check`, 'succeeded', undefined, 0),
  },
]) {
  describe(`a part that asks a person for itself, ${asks}, leaves the join waiting`, () => {
    let id!: string;
    let asking!: string;
    beforeAll(async () => {
      const t = teardowns();
      id = await split(THREE, keys);
      asking = await end(id, 'first', 'succeeded');
      const [task, how] = settle(asking);
      if (how === 'failed') stage.board().settle(task, how, undefined, 1);
      await tick();
      await tick();
      return t.end;
    });
    const s = story(test);
    s.test('the part waits on the person, and its parent does not: its row names the part, its run and what it needs', async () => {
      const own = await served(asking);
      assert.equal(own.state, 'waiting');
      const status = await served(id);
      assert.deepEqual([status.state, status.waitingOnYou], ['onParts', []]);
      assert.deepEqual(await card(), { state: 'waiting', asks: [{ run: asking, part: 'first' }] }, 'their card names the part alone');
      const states = await Promise.all(files.runs.list().map(async (r) => (await served(r.id)).state));
      assert.equal(states.filter((state) => state === 'waiting').length, 1, 'one question is one run that waits on the person');
      assert.deepEqual(await Promise.all(THREE.map(async ({ name }) => (await partOf(id, name)).needsYou)), [true, false, false]);
      assert.equal((await partOf(id, 'first')).blocker, undefined, 'its own run asks, so the join offers nothing of it');
      assert.deepEqual([status.joining?.asking, status.joining?.stopped], [[asking], []]);
      const row = (await rowOf(id, 'gather'))?.message ?? '';
      for (const named of ['first', asking, own.waitingOnYouWords?.[0] ?? 'nothing asked']) assert.ok(row.includes(named), named);
    });
    s.test(
      'REFUSED: the card reads waiting for a part of it, but is not sent on while the parent goes, and the parent is not called off',
      async () => {
        const ACTOR = { kind: 'user', user: 'owner', token: 'laptop' } as const;
        const resent = stage.runWith(stage.board().e, INBOX_RESEND.handler({ name: CARD, actor: ACTOR }));
        await assert.rejects(resent, (err: { _tag?: string }) => err._tag === 'Conflict');
        assert.equal(runRecord(ROOT, id).cancelledAt, undefined);
      },
    );
    s.test('released while it asks, it is told to the step after as its run stood', async () => {
      await release(asking);
      for (const name of ['second', 'third']) {
        const other = await end(id, name, 'succeeded');
        await passes(other);
        await tick();
      }
      await tick();
      await tick();
      assert.ok(briefOf(`${id}-judge`).includes(`- first (${asking}): released by a person: ${ended}`));
    });
  });
}

describe('a run at its join hears of a part from the part, with no timer waited for', () => {
  let id!: string;
  let asking!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split(THREE, 'gate: true\n');
    asking = partRun(id, 'first');
    for (let n = 0; n < 4 && !runRecord(ROOT, asking).steps.implement?.taskId; n++) await tick();
    return t.end;
  });
  const s = story(test);
  const ws = freshWorkingSet();
  const wakes = async (ids: readonly string[]) =>
    (await stage.runWith(stage.board().e, reconciled(stage.board().e, ws, ids, true))).waiters;
  s.test('the part comes to ask: its parent is reconciled next, and names it', async () => {
    await wakes([id, asking]);
    stage.board().settle(`${asking}-implement`, 'succeeded', signed('built'));
    assert.ok((await wakes([asking])).includes(id));
    await wakes([id]);
    assert.deepEqual((await served(id)).joining?.asking, [asking]);
  });
  s.test('answered, the part asks no more: its parent is reconciled next, and counts it', async () => {
    await stage.runWith(stage.board().e, approveRun(asking, 'implement'));
    assert.ok((await wakes([asking])).includes(id));
    await wakes([id]);
    assert.equal((await served(id)).joining?.words, '1 of 3 done');
  });
  s.test('a part gone from pending to at work, asking nothing, is one its parent’s join saw otherwise', async () => {
    const second = partRun(id, 'second');
    for (let n = 0; n < 4 && !runRecord(ROOT, second).steps.implement?.taskId; n++) await tick();
    stage.board().settle(`${second}-implement`, 'working');
    await wakes([second]);
    const [record, next] = [runRecord(ROOT, id), runRecord(ROOT, second)];
    const { gather } = record.steps;
    assert.ok(gather?.join);
    const { join } = gather;
    const seen = (on?: 'work') => {
      const parts = join.parts.map(({ on: _, ...p }) => (p.run === next.id && on ? { ...p, on } : p));
      return { ...record, steps: { ...record.steps, gather: { ...gather, join: { ...join, parts } } } };
    };
    const moved = (on?: 'work') => stage.runWith(stage.board().e, joinsMoved([seen(on)], [next]));
    assert.deepEqual([await moved(), await moved('work')], [[id], []]);
  });
  s.test('a finished part released by hand wakes its parent though its status stands', async () => {
    const off = partRun(id, 'third');
    await stage.runWith(stage.board().e, cancelRun(off));
    await wakes([off]);
    await wakes([id]);
    assert.deepEqual((await served(id)).joining?.stopped, [off]);
    await release(off);
    assert.ok((await wakes([off])).includes(id));
  });
});

describe('a join whose record was written before what a part is on was kept', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split([part('first')]);
    return t.end;
  });
  const s = story(test);
  s.test('it still reads, and the part is served on nothing', async () => {
    const record = runRecord(ROOT, id);
    const { gather } = record.steps;
    assert.ok(gather?.join);
    const parts = gather.join.parts.map(({ on: _, ...before }) => before);
    rewriteRun(ROOT, {
      ...record,
      cancelledAt: new Date().toISOString(),
      steps: { ...record.steps, gather: { ...gather, join: { ...gather.join, parts } } },
    });
    await tick();
    assert.equal((await partOf(id, 'first')).on, null);
  });
});

describe('a part whose run the store no longer has', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split(THREE);
    await stage.runWith(
      stage.board().e,
      Effect.gen(function* () {
        yield* (yield* RunDoor).runs.forget(RunId.read(partRun(id, 'first')));
      }),
    );
    await tick();
    await tick();
    return t.end;
  });
  const s = story(test);
  s.test('the parent asks about it, and its card names the parent: there is no run of the part to go to', async () => {
    const { standing, needsYou } = await partOf(id, 'first');
    assert.deepEqual([standing, needsYou], ['missing', true]);
    assert.deepEqual(await card(), { state: 'waiting', asks: [{ run: id, part: null }] });
  });
  s.test('its one fix to run calls the parent off, and is taken: there is no run of the part to try or release', async () => {
    const { blocker } = await partOf(id, 'first');
    assert.equal(blocker?.reason, 'RunMissing');
    assert.deepEqual(linesOf(blocker), [`nemia cancel ${id}`]);
    await press(id, 'first', `nemia cancel ${id}`);
    assert.ok(runRecord(ROOT, id).cancelledAt);
    await tick();
    assert.equal((await partOf(id, 'first')).blocker, undefined, 'called off, it asks nothing');
  });
});

describe('a daemon restarted in the middle loses nothing and starts nothing twice', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split(THREE);
    return t.end;
  });
  const s = story(test);
  const started = () => files.runs.list().filter((r) => r.startedBy?.run === id).length;
  s.test('restarted once the parts are started, it starts none again and counts from where they are', async () => {
    await end(id, 'first', 'succeeded');
    await restarted();
    await restarted();
    assert.equal(started(), 3);
    assert.equal((await served(id)).joining?.words, '1 of 3 done');
  });
  s.test('restarted between the conclusions kept and the join passed, it passes again and the step after is filed once', async () => {
    await end(id, 'second', 'succeeded');
    const before = runRecord(ROOT, id);
    await end(id, 'third', 'succeeded');
    const kept = path.join(artifactsDir(ROOT, { id }, 'gather'), 'parts.json');
    assert.ok(runRecord(ROOT, id).steps.gather?.join?.passedAt && fs.existsSync(kept));
    rewriteRun(ROOT, before);
    const filed = () => stage.board().filings.filter((task) => task === `${id}-judge`).length;
    const already = filed();
    await restarted();
    await restarted();
    assert.ok(runRecord(ROOT, id).steps.gather?.join?.passedAt);
    assert.equal(filed() - already, 1);
    assert.equal(started(), 3);
    for (const { name } of THREE) assert.ok(briefOf(`${id}-judge`).includes(`${name} is built`));
  });
});

test('a part whose workflow ends on a wait hands on what the step before the wait said', async () => {
  const id = await split([part('first')], '', { 'land.md': '---\nkind: wait\nplace: git\nafter: implement\nwaitsFor: landed\n---\n' });
  await release(await end(id, 'first', 'succeeded'));
  await tick();
  await tick();
  const brief = briefOf(`${id}-judge`);
  assert.ok(brief.includes('first is built'), brief);
});

describe('a split of no parts', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split([]);
    return t.end;
  });
  const s = story(test);
  s.test('starts no run and says so, and the join hands on an empty list at once', async () => {
    assert.equal((await rowOf(id, 'ship'))?.message, SENT_NONE.runs);
    assert.equal((await rowOf(id, 'gather'))?.message, 'no part');
    assert.ok(briefOf(`${id}-judge`).includes('ship started no run'));
  });
});

describe('a part an open join needs is kept, and its parent alone is called off', () => {
  let id!: string;
  beforeAll(async () => {
    const t = teardowns();
    id = await split(THREE);
    await end(id, 'first', 'succeeded');
    return t.end;
  });
  const s = story(test);
  s.test('the part is not forgotten while the join waits', async () => {
    const { kind } = await stage.runWith(stage.board().e, forgetRun(partRun(id, 'first')));
    assert.equal(kind, 'refused');
  });
  s.test('REFUSED: a part held until its parent succeeds would wait on it for ever', async () => {
    await assert.rejects(stage.runWith(stage.board().e, hold(partRun(id, 'third'), [id])));
    assert.equal(runRecord(ROOT, partRun(id, 'third')).hold, undefined);
  });
  s.test('nothing of a join is tried again: the retry is refused', async () => {
    await assert.rejects(stage.runWith(stage.board().e, retryRun(id, 'gather', { mode: 'fresh' })));
  });
  s.test('called off, the parent names the parts still going, a released one too, and they keep running', async () => {
    await release(partRun(id, 'second'));
    const { plan } = await stage.runWith(stage.board().e, cancelRun(id));
    assert.deepEqual(plan.kind === 'cancel' ? plan.parts : [], [partRun(id, 'second'), partRun(id, 'third')]);
    await tick();
    assert.equal((await served(id)).state, 'finished');
    assert.equal(runRecord(ROOT, partRun(id, 'second')).cancelledAt, undefined);
  });
  s.test('and the part may be forgotten then', async () => {
    const { kind } = await stage.runWith(stage.board().e, forgetRun(partRun(id, 'first')));
    assert.equal(kind, 'forgotten');
  });
});

test('the conclusions a join keeps replace a link left at their name, and never follow it', async () => {
  const id = await split([]);
  const file = path.join(artifactsDir(ROOT, { id }, 'gather'), 'parts.json');
  const elsewhere = path.join(ROOT, 'elsewhere.json');
  fs.writeFileSync(elsewhere, 'mine');
  fs.rmSync(file);
  fs.symlinkSync(elsewhere, file);
  const run = runRecord(ROOT, id);
  delete run.steps.gather;
  rewriteRun(ROOT, run);
  await tick();
  assert.ok(fs.lstatSync(file).isFile());
  assert.equal(fs.readFileSync(elsewhere, 'utf8'), 'mine');
});

describe('REFUSED at load: a join written as something it is not', () => {
  const SPLIT = {
    'plan.md': '---\nkind: step\nplace: git\nproduces: plan\noutput: plan.schema.json\n---\nplan it\n',
    'plan.schema.json': SCHEMA,
    'ship.md': '---\nkind: workflow\nplace: git\nworkflow: deliver\nforEach: plan.parts\n---\nsend each on\n',
  };
  const load = (texts: Readonly<Record<string, string>>) => () =>
    loadWorkflows(written(fs.mkdtempSync(path.join(ROOT, 'wf-')), { 'WORKFLOW.md': HEAD, ...SPLIT, ...texts }));
  test('the same folder with its join as it should be loads', () => {
    assert.equal(load({ 'gather.md': '---\nkind: join\nafter: ship\n---\n' })().find((s) => s.name === 'gather')?.kind, 'join');
  });
  const refused = (texts: Readonly<Record<string, string>>) => {
    try {
      load(texts)();
    } catch (e) {
      assert.ok(e instanceof WorkflowError, String(e));
      return e.causes.map(({ reason, field }) => [reason, field]);
    }
    return assert.fail('it loads');
  };
  for (const [why, [reason, key], texts] of [
    [
      'a body, which nothing would read',
      ['FieldValueInvalid', 'kind'],
      { 'gather.md': '---\nkind: join\nafter: ship\n---\nwait for them\n' },
    ],
    ['a key a join does not take', ['FieldValueInvalid', 'check'], { 'gather.md': '---\nkind: join\nafter: ship\ncheck: npm test\n---\n' }],
    [
      'a place, since it cuts no workspace',
      ['FieldValueInvalid', 'place'],
      { 'gather.md': '---\nkind: join\nplace: git\nafter: ship\n---\n' },
    ],
    ['no after:, so no split to wait for', ['FieldValueRequired', 'after'], { 'gather.md': '---\nkind: join\n---\n' }],
    ['a node that is no split', ['FieldValueInvalid', 'after'], { 'gather.md': '---\nkind: join\nafter: plan\n---\n' }],
    [
      'inside a loop, whose rounds would join again',
      ['FieldValueInvalid', 'kind'],
      {
        'gather.md': '---\nkind: join\nafter: ship\n---\n',
        'judge.md': '---\nkind: step\nplace: git\nafter: gather\noutput: judge.schema.json\nloop: plan\nrounds: 2\n---\njudge it\n',
        'judge.schema.json': JSON.stringify({
          type: 'object',
          properties: { findings: { type: 'array', items: { type: 'string' } }, again: { type: 'boolean' } },
          required: ['findings', 'again'],
          additionalProperties: false,
        }),
      },
    ],
  ] satisfies Array<[string, [string, string], Record<string, string>]>)
    test(why, () => assert.deepEqual(refused(texts), [[reason, `steps[gather].${key}`]]));
});

test('the card of a run whose own check was refused reads waiting, as the runs list does, and names that run', async () => {
  const id = await split([part('first')], '', {}, 'check: npm test\n');
  await end(id, 'first', 'succeeded');
  stage.board().settle(`${id}-judge`, 'succeeded', signed('judged'));
  await tick();
  stage.board().settle(`${id}-judge-check`, 'failed', undefined, 1);
  await tick();
  await tick();
  const { state, phase } = await served(id);
  assert.deepEqual([state, phase], ['waiting', 'failed']);
  assert.deepEqual(await card(), { state: 'waiting', asks: [{ run: id, part: null }] });
});

test('the count a pure entry says is the one the objects say, for every split of up to four parts', () => {
  for (let of = 0; of <= 4; of++)
    for (let done = 0; done <= of; done++)
      for (let released = 0; done + released <= of; released++)
        assert.equal(joinCount({ done, released, of }), joinCountWords({ done, released, of }));
});
