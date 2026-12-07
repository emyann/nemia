/**
 * A run a person holds (`nemia hold <run> --until <run>`), as the board reads it: `holdUntil` and `holding` — the hold in the package's
 * words — on the list and the detail, a decision that is the hold and offers nothing, no step waiting on you and no raise, and every verb
 * the board sends refused in the package's words (`heldRefusal`). Each held to what `nemia get runs` and `nemia decide` say of the same
 * run.
 *
 * At shipped defaults: the api's own engine over a store this file seeds, with git for real, though a wait reads none of it, in the
 * harness's scratch store (`root`), and the harness's fake `claude` (test/harness.ts) first on PATH.
 *
 * The runs held on: `p-live`, still working, which may succeed yet; `p-done`, signed off, its branch merged into main (merged or
 * not, it has succeeded); `p-cancelled`, called off before anything of it was filed; `p-failed`, whose one step failed. A pass has read
 * where their branches stand (`passStanding`), which the list reads off `standing.json`.
 */
import { root, SEATED } from './harness.ts';
import { passing } from './passed.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { RunDecision } from 'objects';
import { appOf, liveOf } from '../src/app.ts';
import {
  decideRun,
  engine,
  hold,
  holdAdvice,
  holdWord,
  list,
  passStanding,
  type RunHolding,
  unhold,
  builtin,
  type EngineService,
  type PlaceService,
  runWith as runEngine,
  storeConfigLayer,
  type StoreConfig,
  type StoreRoot,
} from 'agent-orchestrator';
import { Effect } from 'effect';
import { listedRuns, objectOf } from './run-reads.ts';
import {
  askNames,
  asksPrefix,
  dropAsk,
  dropMarker,
  keysUnder,
  markerText,
  plantAsk,
  plantMarker,
  plantRecord,
  recordText,
  runFolderNames,
  runKey,
  runsNow,
  keepSteps,
} from 'agent-orchestrator/testing';

/** The environment this file's api and programs read: the harness's, at shipped defaults, with neither of the daemon's two ceilings set. */
const ENV: NodeJS.ProcessEnv = { ...process.env, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const { app: served, runtime } = appOf(liveOf(ENV));
const app = passing(served, runtime);
/** `program` run over the engine `e`, given the package's git place and the store and settings `ENV` names. */
const runWith = <A, E>(
  e: Parameters<typeof runEngine>[0],
  program: Effect.Effect<A, E, EngineService | PlaceService | StoreRoot | StoreConfig>,
) => runEngine(e, builtin(program.pipe(Effect.provide(storeConfigLayer(ENV)))));
const git = (...args: string[]) =>
  execFileSync(
    'git',
    ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args],
    { cwd: repo, encoding: 'utf8' },
  );
const repo = fs.mkdtempSync(path.join(root, 'repo-'));
git('init', '-q', '-b', 'main');
fs.writeFileSync(path.join(repo, 'README.md'), '# app\n');
git('add', '-A');
git('commit', '-q', '-m', 'base');
const base = git('rev-parse', 'HEAD').trim();

/** A result branch off main with a file of its own committed; merged back into main with `--no-ff` when `merge` says so. */
function branch(name: string, merge: boolean) {
  git('checkout', '-q', '-b', name);
  fs.writeFileSync(path.join(repo, `${name.replaceAll('/', '-')}.txt`), `${name}\n`);
  git('add', '-A');
  git('commit', '-q', '-m', `the work of ${name}`);
  git('checkout', '-q', 'main');
  if (merge) git('merge', '-q', '--no-ff', '-m', `Merge ${name}`, name);
}

const T0 = Date.parse('2026-09-23T09:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const journal = (taskId: string, events: object[]) =>
  write(path.join(root, 'engine', 'tasks', `${taskId}.jsonl`), events.map((event) => `${JSON.stringify(event)}\n`).join(''));
const filed = { kind: 'filed', at: at(0), brief: 'Do it.', cwd: repo, maxAttempts: 1, harness: 'codex' };

/** A step's task that ran once and signed off with `closeout` — its attempt with the usage the engine read of it, when it read one. */
const signedOff = (taskId: string, closeout: object, usage?: object) =>
  journal(taskId, [
    filed,
    { kind: 'starting', at: at(1), attempt: 1 },
    { kind: 'spawned', at: at(1), attempt: 1 },
    {
      kind: 'ended',
      at: at(9),
      attempt: 1,
      sessionId: `ae/${taskId}/1`,
      observed: 'done',
      reason: 'harness',
      closeout,
      ...(usage ? { usage } : {}),
    },
    { kind: 'settled', at: at(9), outcome: 'succeeded' },
  ]);
const working = (taskId: string) =>
  journal(taskId, [filed, { kind: 'starting', at: at(1), attempt: 1 }, { kind: 'spawned', at: at(1), attempt: 1 }]);

const DONE = { outcome: 'done', summary: 'Done.', needs: null, artifacts: [] };
const BLOCKED = { outcome: 'blocked', summary: 'Two ways to go.', needs: 'Warm colours, or cool ones?', artifacts: [] };
const AGAIN = { type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false };

/**
 * A run's record, as `nemia start` writes it with its workflow frozen on it; cancelled as `nemia cancel` marks one, with a file of its own.
 */
function writeRun(id: string, workflow: object[], steps: object, more: { after?: string[]; cancelledAt?: string } = {}) {
  const { cancelledAt, ...rest } = more;
  plantRecord(
    root,
    runKey(id),
    JSON.stringify({
      id,
      repo,
      workspace: repo,
      baseRef: base,
      branch: 'main',
      isolate: true,
      brief: `Run ${id}`,
      createdAt: at(0),
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, workflow),
      steps,
      ...rest,
    }),
  );
  if (cancelledAt) plantMarker(root, id, 'cancelled', cancelledAt);
}

const holdText = (id: string) => markerText(root, id, 'hold');
const HELD_AT = at(30);
/**
 * Held as `nemia hold` writes it: a file of its own beside the record, which the tick lifts — with no `why` and no `by` unless `said` gives
 * them, as code older than `nemia hold --why` wrote it.
 */
const holdOn = (id: string, until: string[], said: { why?: string; by?: string } = {}) =>
  plantMarker(root, id, 'hold', JSON.stringify({ at: HELD_AT, until, ...said }));

const implement = { name: 'implement', after: [], body: 'Implement it.', harness: 'codex' };
const review = { name: 'review', after: ['implement'], body: 'Review it.', harness: 'codex' };

branch('wf/p-live/implement', false);
working('t-p-live');
writeRun('p-live', [implement], { implement: { taskId: 't-p-live', branch: 'wf/p-live/implement' } });
branch('wf/p-done/implement', true);
signedOff('t-p-done', DONE);
writeRun('p-done', [implement], { implement: { taskId: 't-p-done', branch: 'wf/p-done/implement' } });
const cancelledAt = at(20);
writeRun('p-cancelled', [implement], { implement: { taskId: null } }, { cancelledAt });
journal('t-p-failed', [
  filed,
  { kind: 'starting', at: at(1), attempt: 1 },
  { kind: 'spawned', at: at(1), attempt: 1 },
  { kind: 'ended', at: at(9), attempt: 1, sessionId: 'ae/t-p-failed/1', observed: 'failed', reason: 'harness' },
  { kind: 'settled', at: at(9), outcome: 'failed' },
]);
writeRun('p-failed', [implement], { implement: { taskId: 't-p-failed', branch: 'wf/p-failed/implement' } });

/** `plan → implement`, started `--gate plan`: plan signed off, and waits at its gate. */
const GATE = 'h-gate';
writeRun(
  GATE,
  [
    { name: 'plan', after: [], body: 'Plan it.', harness: 'codex' },
    { ...implement, after: ['plan'] },
  ],
  {
    plan: { taskId: `${GATE}-plan`, branch: `wf/${GATE}/plan` },
    implement: { taskId: null },
  },
);
plantRecord(root, runKey(GATE), JSON.stringify({ ...JSON.parse(recordText(root, runKey(GATE)) ?? ''), gates: ['plan'] }));
signedOff(`${GATE}-plan`, DONE);
holdOn(GATE, ['p-live']);

/** `implement ⇄ review`, `rounds: 2`, on round 2, and review asked for a third: out of rounds. */
const LOOP = 'h-loop';
const replies = [{ finding: 'src/flag.ts — the flag is not stored', answer: 'fixed', why: 'It is stored now.' }];
writeRun(LOOP, [implement, { ...review, loop: 'implement', rounds: 2, output: { file: 'review.json', schema: AGAIN } }], {
  implement: { taskId: `${LOOP}-implement-2`, branch: `wf/${LOOP}/implement`, tries: [{ taskId: `${LOOP}-implement-1`, cause: 'round' }] },
  review: { taskId: `${LOOP}-review-2`, branch: `wf/${LOOP}/implement`, tries: [{ taskId: `${LOOP}-review-1`, cause: 'round' }] },
});
signedOff(`${LOOP}-implement-2`, { ...DONE, replies });
signedOff(`${LOOP}-review-2`, { ...DONE, again: true });
holdOn(LOOP, ['p-live']);

/** `palette`, `budget: 1`: its one session cost $1.50 and signed off blocked — over its budget, and raised with a try. */
const BUDGET = 'h-budget';
writeRun(BUDGET, [{ name: 'palette', after: [], body: 'Pick a palette.', harness: 'claude', budget: 1 }], {
  palette: { taskId: `${BUDGET}-palette` },
});
signedOff(`${BUDGET}-palette`, BLOCKED, { costUsd: 1.5 });
holdOn(BUDGET, ['p-live']);

/** `implement → review`: implement signed off blocked, and may be tried again. */
const BLOCKS = 'h-blocked';
writeRun(BLOCKS, [implement, review], {
  implement: { taskId: `${BLOCKS}-implement`, branch: `wf/${BLOCKS}/implement` },
  review: { taskId: null },
});
signedOff(`${BLOCKS}-implement`, BLOCKED);
holdOn(BLOCKS, ['p-live']);

/**
 * `implement → review`, implement signed off, review not filed: the next tick files it once the hold lifts. One for each kind of run a hold
 * can name — one that may still succeed, one that has, one cancelled, one that failed, one the store has none of — and a hold naming
 * none.
 */
const ON = {
  live: ['p-live'],
  done: ['p-done'],
  cancelled: ['p-cancelled'],
  failed: ['p-failed'],
  missing: ['no-such-run'],
  none: [],
} as const;
for (const [kind, until] of Object.entries(ON)) {
  const id = `h-on-${kind}`;
  writeRun(id, [implement, review], { implement: { taskId: `${id}-implement`, branch: `wf/${id}/implement` }, review: { taskId: null } });
  signedOff(`${id}-implement`, DONE);
  holdOn(id, [...until]);
}

/** As `h-on-live`, and called off since. */
const CANCELLED = 'h-cancelled';
writeRun(
  CANCELLED,
  [implement, review],
  { implement: { taskId: `${CANCELLED}-implement`, branch: `wf/${CANCELLED}/implement` }, review: { taskId: null } },
  { cancelledAt: at(40) },
);
signedOff(`${CANCELLED}-implement`, DONE);
holdOn(CANCELLED, ['p-live']);

/** Started `--after p-live`, nothing of it filed, and held until p-done as well. */
const AFTER = 'h-after';
writeRun(AFTER, [implement], { implement: { taskId: null } }, { after: ['p-live'] });
holdOn(AFTER, ['p-done', 'p-live']);
await runWith(engine(ENV), passStanding(runsNow(root).runs.list()));

/** What the board sends, through vite's proxy: JSON, same-origin, and Host rewritten to the api's. */
const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};
const post = (route: string, body: unknown) => app.request(route, { method: 'POST', headers: BOARD, body: JSON.stringify(body) });

/** What the RunList (`GET /api/runs`) says of each run (`status`), by name. */
const listed = async () => new Map((await listedRuns(app)).map((r) => [r.metadata.name, r.status]));
/** The run object's `status` (`GET /api/runs/:id`, a 200 or it throws): its hold, its steps and what waits on you. */
const detail = async (id: string) => (await objectOf(app, id)).status;
const decisionOf = async (id: string) => {
  const res = await app.request(`/api/runs/${id}/decision`);
  assert.equal(res.status, 200);
  return (await res.json()) as RunDecision;
};

/** The holds as the api gives them, back in the package's shape. */
const asWaits = (holding: RunHolding | null | undefined) =>
  (holding?.runs ?? []).map((w) => ({
    run: w.run,
    ...(w.missing ? { missing: true as const } : {}),
    ...(w.cancelledAt ? { cancelledAt: w.cancelledAt } : {}),
    ...(w.failed ? { failed: true as const } : {}),
    ...(w.released ? { released: true as const } : {}),
  }));

/** A `nemia` verb that would release work, anywhere in what a surface says. */
const VERBS = /nemia (approve|retry) /;
const HELD = [GATE, LOOP, BUDGET, BLOCKS, ...Object.keys(ON).map((kind) => `h-on-${kind}`), AFTER];

/** What the package refuses, word for word: what the verb prints at the command line. */
const refusal = async (act: () => Promise<unknown>) => {
  try {
    await act();
  } catch (err) {
    return (err as Error).message;
  }
  return assert.fail('the verb was not refused on a held run');
};

/** Every file under a run's asks directory, waiting or consumed. */
const asked = (id: string) => {
  return askNames(root, id).sort();
};

describe('a person holds a run until another succeeds: the list, the page and the decision say the hold as `nemia get runs` and `nemia decide` do, nothing waits on you, every verb is refused, and it moves while the hold may lift on its own', () => {
  const s = story(test);
  s.test(
    "the list carries each held run's `holdUntil` and `holding` in `nemia get runs`'s words — the runs it waits on as `list` reads them, `word` its `holdWord`, `advice` its `holdAdvice` — and the detail the same",
    async () => {
      const runs = await listed();
      const e = engine(ENV);
      for (const id of HELD) {
        const api = runs.get(id)!;
        const run = runsNow(root).runs.read(id);
        const cli = await runWith(e, list(e, run));
        assert.deepEqual(api.holdUntil, run.hold!.until, id);
        assert.ok(api.holding, id);
        assert.equal(api.holding.at, HELD_AT, id);
        assert.deepEqual(asWaits(api.holding), cli.holding, id);
        assert.equal(api.holding.word, holdWord(cli.holding!), id);
        assert.equal(api.holding.advice, holdAdvice(run, cli.holding!), id);
        assert.deepEqual(asWaits(api.holding), (await runWith(e, decideRun(id))).holding, `${id}: nemia decide's reading, which is list's`);
        assert.deepEqual(
          api.steps.map((s) => [s.name, s.message, s.note]),
          cli.steps.map((s) => [s.name, s.message, s.note ?? null]),
          `${id}: each step as nemia get runs words it`,
        );
        const status = await detail(id);
        assert.deepEqual(
          { holdUntil: status.holdUntil, holding: status.holding, moving: status.moving },
          { holdUntil: api.holdUntil, holding: api.holding, moving: api.moving },
          id,
        );
      }
      assert.deepEqual(runs.get(GATE)!.holding, {
        at: HELD_AT,
        runs: [{ run: 'p-live', missing: false, cancelledAt: null, failed: false, released: false }],
        word: 'held until p-live succeeds',
        advice: `nothing of ${GATE} is filed, and nothing is asked of you, until p-live has succeeded; to go on before then: nemia hold ${GATE} --off`,
        waitingOnYou: false,
      });
      assert.deepEqual(
        [runs.get('p-live')!.holdUntil, runs.get('p-live')!.holding],
        [[], null],
        'a run nobody holds says so with an empty list and a null, not a missing field',
      );
      assert.deepEqual([(await detail('p-live')).holdUntil, (await detail('p-live')).holding], [[], null]);
    },
  );
  s.test(
    'REFUSED while held: no step of a held run waits on you, none is offered an approval or a raise, and nothing is left to decide — where the same run unheld waits on you for each',
    async () => {
      const runs = await listed();
      for (const id of HELD) {
        const api = runs.get(id)!;
        assert.deepEqual([api.waitingOnYou, api.waitingOnYouWords, api.toDecide], [[], [], null], id);
        const status = await detail(id);
        assert.deepEqual(
          status.steps.map((s) => [s.approve, s.raise, s.asked]),
          status.steps.map(() => [null, null, null]),
          id,
        );
        assert.doesNotMatch(JSON.stringify(api.steps.map((s) => s.note)), VERBS, id);
      }
      const unheld: Record<string, string[]> = {
        [GATE]: ['approve plan'],
        [LOOP]: ['review'],
        [BUDGET]: ['palette'],
        [BLOCKS]: ['implement'],
      };
      for (const [id, onYou] of Object.entries(unheld)) {
        const hold = holdText(id) ?? '';
        dropMarker(root, id, 'hold');
        try {
          const run = (await listed()).get(id)!;
          assert.deepEqual(
            [run.holdUntil, run.holding, run.waitingOnYouWords],
            [[], null, onYou],
            `${id}: the rule, not the fixture: it waits on you once the hold is lifted`,
          );
        } finally {
          plantMarker(root, id, 'hold', hold);
        }
      }
      const status = await detail(BUDGET);
      assert.equal(status.steps[0].message, 'over budget $1.50 of $1');
    },
  );
  s.test(
    "a held run's decision is `holding`, and nothing else: what `nemia decide` prints for it, with no command — where the same run unheld is offered one",
    async () => {
      const runs = await listed();
      const e = engine(ENV);
      for (const id of [GATE, LOOP, BUDGET, BLOCKS, 'h-on-live', 'h-on-missing']) {
        const body = await decisionOf(id);
        assert.deepEqual(body, { holding: runs.get(id)!.holding }, id);
        const said = await runWith(e, decideRun(id));
        assert.deepEqual(said.offers, [], id);
        assert.deepEqual(said.answering, {}, id);
        assert.doesNotMatch(JSON.stringify(said.gates), VERBS, id);
      }
      const offered: Record<string, RegExp> = {
        [GATE]: /^nemia approve h-gate plan$/,
        [LOOP]: /^nemia (retry h-loop review --round|approve h-loop review )/,
        [BUDGET]: /^nemia retry h-budget palette --budget/,
        [BLOCKS]: /^nemia retry h-blocked implement$/,
      };
      for (const [id, command] of Object.entries(offered)) {
        const hold = holdText(id) ?? '';
        dropMarker(root, id, 'hold');
        try {
          const decided = await decisionOf(id);
          assert.ok('commands' in decided, `${id}: ${JSON.stringify(decided)}`);
          const { commands } = decided;
          assert.ok(
            commands.some((c) => command.test(c.command)),
            `${id}, lifted, is offered the verb the hold refused: the decision reads the hold, not the run's steps: ${JSON.stringify(commands)}`,
          );
        } finally {
          plantMarker(root, id, 'hold', hold);
        }
      }
      const back = await decisionOf(GATE);
      assert.ok('holding' in back && back.holding, 'the hold is back');
    },
  );
  s.test(
    'a step over its budget on a held run is offered no raise, and `nemia decide` says nothing waits on you for it — the run is held, not over budget on you',
    async () => {
      const said = await runWith(engine(ENV), decideRun(BUDGET));
      assert.deepEqual(said.decision, { kind: 'running', waiting: [] });
      assert.doesNotMatch(said.overBudgetLine ?? '', /waiting on you/);
      assert.doesNotMatch(said.overBudgetLine ?? '', VERBS);
      const status = await detail(BUDGET);
      assert.equal(status.steps[0].raise, null);
      assert.deepEqual(status.waitingOnYou, []);
    },
  );
  s.test(
    'REFUSED at shipped defaults: every verb the board sends for a held run — approve, send back, try, raise, round, accept — is a 409, and nothing is written',
    async () => {
      const cases: Array<[string, string, unknown]> = [
        [GATE, `/api/namespaces/default/runs/${GATE}/steps/plan/approve`, { message: 'Ship it.' }],
        [GATE, `/api/namespaces/default/runs/${GATE}/steps/plan/retry`, { mode: 'continue', message: 'Store it first.' }],
        [BLOCKS, `/api/namespaces/default/runs/${BLOCKS}/steps/implement/retry`, { mode: 'continue', message: 'Warm ones.' }],
        [BUDGET, `/api/namespaces/default/runs/${BUDGET}/steps/palette/retry`, { mode: 'continue', message: 'Warm ones.', budget: 5 }],
        [LOOP, `/api/namespaces/default/runs/${LOOP}/steps/review/retry`, { mode: 'continue', round: true }],
        [LOOP, `/api/namespaces/default/runs/${LOOP}/steps/review/approve`, { message: 'The findings are follow-up work.' }],
      ];
      for (const [id, route, body] of cases) {
        const res = await post(route, body);
        assert.equal(res.status, 409, route);
        assert.deepEqual(asked(id), [], `nothing written: ${route}`);
      }
    },
  );
  s.test(
    "a hold that waits on a person says so (`onYou`) — a run the store has none of, a cancelled run, a run that failed — and one on a run that may still succeed, or has, or naming no run, the person's word already given, does not",
    async () => {
      const runs = await listed();
      const onYou = Object.fromEntries(Object.keys(ON).map((kind) => [kind, runs.get(`h-on-${kind}`)!.holding!.waitingOnYou]));
      assert.deepEqual(onYou, { live: false, done: false, cancelled: true, failed: true, missing: true, none: false });
      for (const kind of Object.keys(ON)) {
        const holding = runs.get(`h-on-${kind}`)!.holding!;
        assert.equal(
          holding.waitingOnYou,
          holding.advice.includes('yours to'),
          `${kind}: held to nemia decide's own words rather than a copy of its rule: its advice names the way out exactly when a person has to act`,
        );
      }
      assert.deepEqual(runs.get('h-on-done')!.holding!.runs, [
        { run: 'p-done', missing: false, cancelledAt: null, failed: false, released: true },
      ]);
      assert.deepEqual(runs.get('h-on-cancelled')!.holding!.runs, [
        { run: 'p-cancelled', missing: false, cancelledAt, failed: false, released: false },
      ]);
      assert.deepEqual(runs.get('h-on-failed')!.holding!.runs, [
        { run: 'p-failed', missing: false, cancelledAt: null, failed: true, released: false },
      ]);
      assert.deepEqual(runs.get('h-on-missing')!.holding!.runs, [
        { run: 'no-such-run', missing: true, cancelledAt: null, failed: false, released: false },
      ]);
      assert.equal(runs.get('h-on-none')!.holding!.word, 'held until a person lifts it');
      assert.deepEqual(runs.get('h-on-none')!.holding!.runs, []);
      assert.deepEqual(runs.get('h-on-none')!.waitingOnYou, [], 'a hold naming no run asks nothing of anyone');
    },
  );
  s.test(
    'a held run moves as it would unheld while its hold may lift on its own — the tick files what is due once it does — and not once only a person lifts it; nothing is due while it stands',
    async () => {
      const runs = await listed();
      const moving = Object.fromEntries(Object.keys(ON).map((kind) => [kind, runs.get(`h-on-${kind}`)!.moving]));
      assert.deepEqual(moving, { live: true, done: true, cancelled: false, failed: false, missing: false, none: false });
      for (const kind of Object.keys(ON)) assert.equal(runs.get(`h-on-${kind}`)!.status, 'running', kind);
      for (const id of [GATE, LOOP, BUDGET, BLOCKS])
        assert.equal(runs.get(id)!.moving, false, `${id}: a run that would wait on you unheld moves no more for being held`);

      plantAsk(root, BLOCKS, 'retry-implement-2', JSON.stringify({ mode: 'continue' }));
      try {
        const status = await detail(BLOCKS);
        assert.equal(
          status.steps.find((s) => s.name === 'implement')!.asked,
          null,
          'a try asked by hand beside the verb that refuses it is not asked yet',
        );
        assert.deepEqual(status.waitingOnYou, []);
        assert.equal(status.moving, true, 'it is filed once the hold lifts, so the run moves while it may');
        assert.deepEqual(await decisionOf(BLOCKS), { holding: status.holding });
        holdOn(BLOCKS, ['no-such-run']);
        assert.equal((await detail(BLOCKS)).moving, false, 'on a hold only a person lifts, it does not');
      } finally {
        dropAsk(root, BLOCKS, 'retry-implement-2');
        holdOn(BLOCKS, ['p-live']);
      }
    },
  );
  s.test('a held run called off reads as called off: no hold, nothing waiting on you, and nothing to decide', async () => {
    const run = (await listed()).get(CANCELLED)!;
    assert.deepEqual([run.status, run.holdUntil, run.holding, run.waitingOnYou, run.moving], ['cancelled', [], null, [], false]);
    const status = await detail(CANCELLED);
    assert.deepEqual([status.holdUntil, status.holding], [[], null]);
    assert.deepEqual(await decisionOf(CANCELLED), { nothing: `cancelled at ${at(40)} — nothing to decide` });
    assert.equal((await runWith(engine(ENV), list(engine(ENV), runsNow(root).runs.read(CANCELLED)))).holding, undefined);
  });
  s.test(
    'a run waiting on runs and held as well is both, as `nemia decide` says both: its decision carries the wait and the hold',
    async () => {
      const run = (await listed()).get(AFTER)!;
      assert.ok(run.holding);
      assert.deepEqual(
        run.holding.runs.map((w) => [w.run, w.released]),
        [['p-live', false]],
        'a hold names what has not succeeded',
      );
      assert.equal(run.holding.word, 'held until p-live succeeds');
      const body = await decisionOf(AFTER);
      assert.deepEqual(Object.keys(body).sort(), ['holding', 'waiting']);
      assert.ok('waiting' in body);
      assert.deepEqual(body.holding, run.holding);
      assert.equal(body.waiting.word, 'waiting on p-live');
      const said = await runWith(engine(ENV), decideRun(AFTER));
      assert.deepEqual(asWaits(body.holding), said.holding);
    },
  );
});

/** A lift as the board sends it: a DELETE with an empty JSON body, through the same guard as every write. */
const lift = (id: string, headers: Record<string, string> = BOARD) =>
  app.request(`/api/namespaces/default/runs/${id}/hold`, { method: 'DELETE', headers, body: '{}' });

/** Every file of a run in the store's `runs/`, and what each holds: what a refusal must leave as it was. */
const filesOf = (id: string) =>
  Object.fromEntries([
    ...runFolderNames(root)
      .filter((name) => name.startsWith(`${id}.`) && fs.statSync(path.join(root, 'runs', name)).isFile())
      .map((name) => [name, fs.readFileSync(path.join(root, 'runs', name), 'utf8')]),
    ...[runKey(id), ...keysUnder(root, asksPrefix(id))].map((key) => [key, recordText(root, key)]),
  ]);

/** As `h-gate`, held until p-live: lifted by the tests below, so none of the others reads it. */
const LIFT = 'h-lift';
writeRun(
  LIFT,
  [
    { name: 'plan', after: [], body: 'Plan it.', harness: 'codex' },
    { ...implement, after: ['plan'] },
  ],
  {
    plan: { taskId: `${LIFT}-plan`, branch: `wf/${LIFT}/plan` },
    implement: { taskId: null },
  },
);
plantRecord(root, runKey(LIFT), JSON.stringify({ ...JSON.parse(recordText(root, runKey(LIFT)) ?? ''), gates: ['plan'] }));
signedOff(`${LIFT}-plan`, DONE);

/**
 * Pruned, as `nemia prune` marks a run: `h-pruned-held` with a hold written by hand, since no verb holds a pruned run, and `h-pruned` with
 * none.
 */
const PRUNED = { at: at(50), worktrees: [] };
for (const id of ['h-pruned-held', 'h-pruned']) {
  writeRun(id, [implement, review], { implement: { taskId: `${id}-implement`, branch: `wf/${id}/implement` }, review: { taskId: null } });
  signedOff(`${id}-implement`, DONE);
  plantMarker(root, id, 'pruned', JSON.stringify(PRUNED));
}

describe('a hold lifted on the board is lifted as `nemia hold --off` lifts it, a hand-written one on a pruned run as well', () => {
  const s = story(test);
  s.test(
    'a hold lifted on the board is lifted as `nemia hold --off` lifts it: its file gone, the list and the page say no hold, and the gate it hid is offered again',
    async () => {
      holdOn(LIFT, ['p-live']);
      assert.equal((await listed()).get(LIFT)!.holding?.word, 'held until p-live succeeds');
      const res = await lift(LIFT);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { id: LIFT, lifted: true, hold: { at: HELD_AT, until: ['p-live'] } });
      assert.equal(holdText(LIFT) !== undefined, false);
      const run = (await listed()).get(LIFT)!;
      assert.deepEqual([run.holdUntil, run.holding, run.waitingOnYouWords], [[], null, ['approve plan']]);
      const status = await detail(LIFT);
      assert.deepEqual([status.holdUntil, status.holding], [[], null]);
      assert.equal(status.steps.find((s) => s.name === 'plan')!.approve !== null, true);
      const decided = await decisionOf(LIFT);
      assert.ok('commands' in decided, JSON.stringify(decided));
      assert.ok(decided.commands.some((c) => c.command === `nemia approve ${LIFT} plan`));
      const again = await lift(LIFT);
      assert.equal(again.status, 409, "lifted, it is held no more: a second lift is the package's refusal");
      assert.equal(((await again.json()) as { error: string }).error, await refusal(() => runWith(engine(ENV), unhold(LIFT))));
    },
  );
  s.test(
    'a hold written by hand on a pruned run is lifted, as `nemia hold --off` lifts it: nothing of the run is filed again either way',
    async () => {
      holdOn('h-pruned-held', ['p-live']);
      assert.ok((await listed()).get('h-pruned-held')!.holding, 'the board says the hold, so it offers the lift');
      const res = await lift('h-pruned-held');
      assert.equal(res.status, 200);
      assert.equal(holdText('h-pruned-held') !== undefined, false);
      assert.ok(markerText(root, 'h-pruned-held', 'pruned') !== undefined, 'still pruned');
    },
  );
});

describe('DELETE /api/namespaces/:namespace/runs/:runId/hold refuses, writing nothing: a run nobody holds is a 409, a run the store has not a 404', () => {
  test('REFUSED at shipped defaults: a lift of a run nobody holds — one never held, a pruned one — is a 409 in the words of `nemia hold --off`, and nothing is written', async () => {
    for (const id of ['p-live', 'h-pruned']) {
      const before = filesOf(id);
      const res = await lift(id);
      assert.equal(res.status, 409, id);
      const { error } = (await res.json()) as { error: string };
      assert.equal(error, await refusal(() => runWith(engine(ENV), unhold(id))), id);
      assert.match(error, new RegExp(`^${id} is not held, so there is no hold to lift`), id);
      assert.deepEqual(filesOf(id), before, id);
    }
  });
  test('REFUSED at shipped defaults: a lift of a run the store has not — none by that id, one removed with its hold file left behind, an id no run can have — is a 404, and nothing is written', async () => {
    plantMarker(root, 'h-removed', 'hold', JSON.stringify({ at: HELD_AT, until: ['p-live'] }));
    for (const id of ['no-such-run', 'h-removed', 'Not_A_Run']) {
      const before = [...runFolderNames(root), ...keysUnder(root, '/registry/')].sort();
      const res = await lift(id);
      assert.equal(res.status, 404, id);
      assert.match(((await res.json()) as { error: string }).error, new RegExp(`^No run '${id}' in this store`), id);
      assert.deepEqual([...runFolderNames(root), ...keysUnder(root, '/registry/')].sort(), before, id);
    }
    assert.ok(
      holdText('h-removed') !== undefined,
      'the stray hold file, standing where nemia delete runs took the record, is left for `nemia hold --off` or a person',
    );
  });
});

/** `plan → implement`, started `--gate plan`: plan signed off and waiting at its gate, held with a person's words and name. */
const SAID = 'h-said';
writeRun(
  SAID,
  [
    { name: 'plan', after: [], body: 'Plan it.', harness: 'codex' },
    { ...implement, after: ['plan'] },
  ],
  { plan: { taskId: `${SAID}-plan`, branch: `wf/${SAID}/plan` }, implement: { taskId: null } },
);
plantRecord(root, runKey(SAID), JSON.stringify({ ...JSON.parse(recordText(root, runKey(SAID)) ?? ''), gates: ['plan'] }));
signedOff(`${SAID}-plan`, DONE);

/**
 * `implement → review`, implement signed off on a branch of its own, review not filed, and held by nobody: what the board holds with a
 * POST. `h-circle-a` is held until `h-circle-b`, so a hold of `h-circle-b` until `h-circle-a` would wait for ever.
 */
const PUT = 'h-put';
for (const id of [PUT, 'h-circle-a', 'h-circle-b']) {
  branch(`wf/${id}/implement`, false);
  writeRun(id, [implement, review], { implement: { taskId: `${id}-implement`, branch: `wf/${id}/implement` }, review: { taskId: null } });
  signedOff(`${id}-implement`, DONE);
}
holdOn('h-circle-a', ['h-circle-b']);

/** A hold put as the board sends it: a POST of `body` as JSON, through the same guard as every write. */
const put = (id: string, body: unknown, headers: Record<string, string> = BOARD) =>
  app.request(`/api/namespaces/default/runs/${id}/hold`, { method: 'POST', headers, body: JSON.stringify(body) });

/** What the package refuses of `nemia hold <id> --until …`, word for word: `hold`'s own message. */
const holdRefused = (id: string, until: string[]) => refusal(() => runWith(engine(ENV), hold(id, until)));

describe("a hold put on the board is put as `nemia hold --until --why --by` puts it, in the package's words on the list, the page and the gate it holds back, and the lift answers them", () => {
  const s = story(test);
  s.test(
    "a hold's why and who put it are in `holding.word` on the list and the detail, and in the note of the gate it holds back — the package's words, never the api's — and a lift answers them",
    async () => {
      holdOn(SAID, ['p-live'], { why: 'merge conflicts in five files', by: 'operator' });
      const words = 'held until p-live succeeds (why: merge conflicts in five files; by operator)';
      const run = runsNow(root).runs.read(SAID);
      const cli = await runWith(engine(ENV), list(engine(ENV), run));
      const api = (await listed()).get(SAID)!;
      assert.equal(api.holding?.word, words);
      assert.equal(api.holding.word, holdWord(cli.holding!, run.hold));
      assert.equal((await detail(SAID)).holding?.word, words);
      assert.equal(api.holding.why, 'merge conflicts in five files', "the list's why, a field of its own");
      assert.equal(api.holding.by, 'operator', "the list's by, a field of its own");
      assert.equal((await detail(SAID)).holding?.why, 'merge conflicts in five files', "the page's why");
      assert.equal((await detail(SAID)).holding?.by, 'operator', "the page's by");
      const note = `${words}; its approval is asked once the hold lifts`;
      assert.equal(api.steps.find((s) => s.name === 'plan')!.note, note, "the list's gate note");
      assert.equal((await detail(SAID)).steps.find((s) => s.name === 'plan')!.note, note, "the page's gate note");
      assert.equal((await listed()).get(GATE)!.holding?.word, 'held until p-live succeeds', 'a hold older code wrote says the plain line');
      assert.equal((await listed()).get(GATE)!.holding?.why, undefined, 'a hold older code wrote serves no why');
      assert.equal((await listed()).get(GATE)!.holding?.by, undefined, 'a hold older code wrote serves no by');
      const res = await lift(SAID);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), {
        id: SAID,
        lifted: true,
        hold: { at: HELD_AT, until: ['p-live'], why: 'merge conflicts in five files', by: 'operator' },
      });
    },
  );
  s.test(
    "a hold put on the board is put as `nemia hold --until --why` puts it: its file written with the why and the api's user as `by` beside the caller as its actor, the list and the page say it in `nemia get runs`'s words, and the lift takes it back",
    async () => {
      const res = await put(PUT, { until: ['p-live'], why: 'merge conflicts' });
      assert.equal(res.status, 200);
      const answer = (await res.json()) as {
        id: string;
        lifted: boolean;
        hold: { at: string; until: string[]; why?: string; by?: string; actor?: unknown };
      };
      const by = os.userInfo().username;
      assert.deepEqual(
        answer,
        { id: PUT, lifted: false, hold: { at: answer.hold.at, until: ['p-live'], why: 'merge conflicts', by, actor: SEATED } },
        'the free-text `by` beside the caller who put it',
      );
      assert.deepEqual(JSON.parse(holdText(PUT) ?? ''), answer.hold, 'the file is the hold the answer says');
      const words = `held until p-live succeeds (why: merge conflicts; by ${by})`;
      const run = runsNow(root).runs.read(PUT);
      assert.equal(holdWord((await runWith(engine(ENV), list(engine(ENV), run))).holding!, run.hold), words, "nemia get runs's line");
      assert.equal((await listed()).get(PUT)!.holding?.word, words);
      assert.equal((await detail(PUT)).holding?.word, words);
      assert.equal((await lift(PUT)).status, 200);
      assert.equal(holdText(PUT) !== undefined, false);
      assert.deepEqual(
        JSON.parse(markerText(root, PUT, 'unheld') ?? ''),
        { since: answer.hold.at, actor: SEATED },
        'who lifted it kept beside the run, paired by the moment of the hold it lifted',
      );
      assert.deepEqual(runsNow(root).runs.read(PUT).unheld, { since: answer.hold.at, actor: SEATED }, 'read with the run');
    },
  );
  s.test('a hold put with no run to wait on, `{until: []}` or `{}`, holds the run until DELETE lifts it, and asks nothing', async () => {
    for (const body of [{ until: [] }, { why: 'folded into an intake' }]) {
      const res = await put(PUT, body);
      assert.equal(res.status, 200, JSON.stringify(body));
      assert.deepEqual((JSON.parse(holdText(PUT) ?? '') as { until: unknown }).until, []);
      const row = (await listed()).get(PUT)!;
      assert.match(row.holding?.word ?? '', /^held until a person lifts it/);
      assert.equal(row.holding?.waitingOnYou, false);
      assert.deepEqual(row.holdUntil, []);
      assert.deepEqual(row.waitingOnYou, []);
      assert.match((await detail(PUT)).holding?.word ?? '', /^held until a person lifts it/);
      assert.equal((await lift(PUT)).status, 200);
      assert.equal(holdText(PUT) !== undefined, false);
    }
  });
  s.test('a hold put on the board takes its `by` where the body gives one, as `nemia hold --by` does', async () => {
    const res = await put(PUT, { until: ['p-live'], by: 'operator' });
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { hold: { by?: string } }).hold.by, 'operator');
    assert.equal((await listed()).get(PUT)!.holding?.word, 'held until p-live succeeds (by operator)');
    assert.equal((await lift(PUT)).status, 200);
  });
});

describe('POST /api/namespaces/:namespace/runs/:runId/hold refuses, writing nothing: arguments `nemia hold` refuses a 422, a body it does not take a 400, a run the store has not a 404, a hold `hold` refuses a 409', () => {
  test('REFUSED at shipped defaults: a hold whose arguments `nemia hold` refuses — a why over 200 characters, a blank by — is a 422 in its words, before the run is read, and nothing is written', async () => {
    const cases: Array<[unknown, string]> = [
      [{ until: ['p-live'], why: 'x'.repeat(201) }, '--why'],
      [{ until: ['p-live'], by: '  ' }, '--by'],
    ];
    for (const [body, words] of cases) {
      const before = filesOf(PUT);
      const res = await put(PUT, body);
      assert.equal(res.status, 422, JSON.stringify(body));
      const { error } = (await res.json()) as { error: string };
      assert.ok(error.includes(words), error);
      assert.ok(error.startsWith('nemia hold') || error.startsWith('--'), `the package's words, not the api's: ${error}`);
      assert.deepEqual(filesOf(PUT), before, JSON.stringify(body));
    }
  });
  test('REFUSED at shipped defaults: a hold whose body `RunHold` does not read is a 400 naming the key — `until` not a list, `why` not text — and nothing is written; a key it does not hold, `off` among them, is no part of it (run-actions.test.ts)', async () => {
    const cases: Array<[unknown, string]> = [
      [{ until: 'p-live' }, 'payload.until'],
      [{ until: ['p-live'], why: 3 }, 'payload.why'],
    ];
    for (const [body, field] of cases) {
      const before = filesOf(PUT);
      const res = await put(PUT, body);
      assert.equal(res.status, 400, JSON.stringify(body));
      const said = (await res.json()) as { error: string; field: string };
      assert.ok(said.field.startsWith(field), `${field}: ${JSON.stringify(said)}`);
      assert.match(said.error, /^POST \/api\/namespaces\/default\/runs\/h-put\/hold /);
      assert.deepEqual(filesOf(PUT), before, JSON.stringify(body));
    }
  });
  test('REFUSED at shipped defaults: a hold of a run the store does not have is a 404, and nothing is written', async () => {
    const before = [...runFolderNames(root), ...keysUnder(root, '/registry/')].sort();
    const res = await put('h-nope', { until: ['p-live'] });
    assert.equal(res.status, 404);
    assert.match(((await res.json()) as { error: string }).error, /^No run 'h-nope' in this store/);
    assert.deepEqual([...runFolderNames(root), ...keysUnder(root, '/registry/')].sort(), before);
  });
  test("REFUSED at shipped defaults: a hold `hold` refuses — a run already held, a cancelled run, a run to wait on the store does not have, the run itself, a run that waits on this one — is a 409 in `nemia hold`'s words, and nothing is written", async () => {
    const cases: Array<[string, string[], string]> = [
      [GATE, ['p-done'], 'is already held until p-live succeeds'],
      [CANCELLED, ['p-live'], 'was cancelled at'],
      [PUT, ['p-nope'], 'the store has no run p-nope'],
      [PUT, [PUT], 'that is h-put itself'],
      ['h-circle-b', ['h-circle-a'], 'h-circle-a'],
    ];
    for (const [id, until, words] of cases) {
      const before = filesOf(id);
      const res = await put(id, { until });
      assert.equal(res.status, 409, `${id} until ${until}`);
      const { error } = (await res.json()) as { error: string };
      assert.equal(error, await holdRefused(id, until), `${id}: nemia hold's words, unchanged`);
      assert.ok(error.includes(words), error);
      assert.deepEqual(filesOf(id), before, id);
    }
  });
});

test('a lift sent with `{}`, as the board sends it, is still the DELETE it was: the put reads its body strictly, and the lift reads none', async () => {
  holdOn(PUT, ['p-live']);
  const res = await lift(PUT);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: PUT, lifted: true, hold: { at: HELD_AT, until: ['p-live'] } });
});

test('POST /api/namespaces/:namespace/runs/:runId/release lets go the waiters of a run that failed, once, and the run held on it goes on', async () => {
  const before = (await listed()).get('h-on-failed')!;
  assert.equal(before.holding?.waitingOnYou, true);
  const res = await post('/api/namespaces/default/runs/p-failed/release', {});
  assert.equal(res.status, 200);
  const { id, released } = (await res.json()) as { id: string; released: { at: string } };
  assert.equal(id, 'p-failed');
  assert.ok(released.at);
  assert.ok(markerText(root, 'p-failed', 'released') !== undefined, 'the same marker `nemia release` writes');
  assert.equal((await listed()).get('h-on-failed')!.holding?.waitingOnYou, false);
  assert.equal((await post('/api/namespaces/default/runs/p-failed/release', {})).status, 409, 'written once: a second release is refused');
  assert.equal((await post('/api/namespaces/default/runs/no-such-run/release', {})).status, 404);
});
