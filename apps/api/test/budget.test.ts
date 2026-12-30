/**
 * What a step and a run cost, and a step held on its budget, as the board reads them: the engine's `costUsd`, `apiMs` and `toolMs` on
 * `used`, `cost` on a run and on each of its time's totals, `spent`, `budget` and `raise` on a step, the words `nemia get runs` and `nemia
 * decide` say of a step past its cap — and a raise, asked for through POST …/retry, of a try or with `"round": true` of a round, with a
 * `budget`, refused as the package refuses it.
 *
 * One table of the raises the package refuses, then two stories: a run whose steps went over their budgets, read on the detail, the
 * list and the decision, read again once pruned, and raised; and steps past their budget on their own work, answered and rechecked with
 * a raise. Each refusal's words are asserted equal to the package verb's own; a row reads the status and the facts they name.
 *
 * On the stand-ins: the runtime's test engine, each task filed and moved by hand (`engine().settle`), and the test place, under
 * the run records this file seeds. One engine for the file, since its runs are seeded as it loads and its tests read them in turn.
 */
import { causeOf, root, SEATED } from './harness.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { Status, RunDecision } from 'objects';
import { decideRun, list, prunedKept, prunedWords, retryRun, roundRun, usedLines } from 'agent-orchestrator';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import {
  askNames,
  askText,
  askWhere,
  dropAsk,
  dropMarker,
  keepSteps,
  plantMarker,
  plantRun,
  retryAsk,
  roundAsk,
  runsNow,
  runText,
  testPlace,
} from 'agent-orchestrator/testing';
import { appOver, beforeEachTest, eachTest, engineFor, runOver } from './placed.ts';
import { story } from 'test-kit/checkpoints';
import { listedOf, objectOf, stepOf, timelineOf } from './run-reads.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const runWith = runOver(() => stand().layer);
const app = eachTest(() => appOver(standIn(), stand()));

type RetryHow = import('agent-orchestrator').RetryHow;

const T0 = Date.parse('2026-09-15T06:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
/**
 * A step's task that ran once from `from` seconds, and signed off with `closeout` — its attempt with the usage the engine read of it, when
 * it read one.
 */
const session = (taskId: string, harness: string, from: number, closeout: object, usage?: object) => {
  Effect.runSync(engine().file({ id: taskId, brief: 'Do it.', cwd: '/code/app', harness }));
  standIn().settle(taskId, 'succeeded', {
    startedAt: at(from + 1),
    spawnedAt: at(from + 1),
    endedAt: at(from + 60),
    exitCode: 0,
    closeout,
    ...(usage ? { usage } : {}),
  });
};

/**
 * A check that ran to its end and exited 1: a refusal — on the engine's record, which the api reads and `nemia get runs` reads
 * (`exitVerdicts`), so the two agree — and what it printed.
 */
const refusedCheck = (taskId: string, from: number) => {
  Effect.runSync(engine().file({ id: taskId, brief: 'npm test', cwd: '/code/app', harness: 'check' }));
  standIn().settle(taskId, 'failed', {
    startedAt: at(from),
    spawnedAt: at(from),
    endedAt: at(from + 10),
    exitCode: 1,
    printed: { stdout: 'not ok 1 - tokens are colours\n# fail 1\n' },
  });
};

const done = (summary: string, more: object = {}) => ({ outcome: 'done', summary, needs: null, artifacts: [], ...more });

/** What the engine read of each Claude Code session: its cost, and the time it counted waiting on the model and running tools. */
const USAGE = {
  implement1: { responses: 20, toolCalls: 40, inputTokens: 900_000, outputTokens: 20_000, costUsd: 1.2, apiMs: 240_000, toolMs: 15_000 },
  implement2: { responses: 10, toolCalls: 12, inputTokens: 400_000, outputTokens: 8_000, costUsd: 0.9, apiMs: 100_000, toolMs: 4_000 },
  tokens1: { responses: 14, toolCalls: 31, inputTokens: 600_000, outputTokens: 12_000, costUsd: 1.75, apiMs: 300_000, toolMs: 20_000 },
  tokens2: { responses: 16, toolCalls: 29, inputTokens: 700_000, outputTokens: 14_000, costUsd: 2.5, apiMs: 420_000, toolMs: 31_000 },
  /** Codex's stream carries no cost: a session nobody priced. */
  review: { toolCalls: 6, inputTokens: 50_000, outputTokens: 2_000 },
};

/**
 * R: `implement` has `budget: 2`, and its two rounds cost $1.20 and $0.90. `review` loops back to it, on Codex, which prices nothing, and
 * asked for a third round — which would file implement again, past its cap. `tokens` has `budget: 3`, and its two tries cost $1.75 and
 * $2.50, each refused by its check.
 */
const R = 'r-cost';
const again = { type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false };
plantRun(
  root,
  R,
  JSON.stringify({
    id: R,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'What it cost',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(root, [
      { name: 'implement', after: [], body: 'Implement it.', harness: 'claude', budget: 2 },
      {
        name: 'review',
        after: ['implement'],
        body: 'Review it.',
        harness: 'codex',
        loop: 'implement',
        rounds: 3,
        output: { file: 'review.json', schema: again },
      },
      { name: 'tokens', after: [], body: 'Pick the tokens.', harness: 'claude', budget: 3, check: 'npm test' },
    ]),
    steps: {
      implement: { taskId: 't-implement-2', tries: [{ taskId: 't-implement-1', cause: 'round' }] },
      review: { taskId: 't-review-2', tries: [{ taskId: 't-review-1', cause: 'round' }] },
      tokens: {
        taskId: 't-tokens-2',
        check: { taskId: 't-tokens-2-check' },
        tries: [{ taskId: 't-tokens-1', check: { taskId: 't-tokens-1-check' }, cause: 'continue' }],
      },
    },
  }),
);
beforeEachTest(() => {
  session('t-implement-1', 'claude', 0, done('Implemented it.'), USAGE.implement1);
  session('t-review-1', 'codex', 100, done('Two findings.', { again: true }), USAGE.review);
  session(
    't-implement-2',
    'claude',
    200,
    done('Answered the review.', {
      /**
       * A loop's target owes its answers to the findings of the review before it: without them it reads unsigned, and a try would take
       * it on.
       */
      replies: [{ finding: 'src/cache.ts — never expires', answer: 'fixed', why: 'It expires now.' }],
    }),
    USAGE.implement2,
  );
  session('t-review-2', 'codex', 300, done('One finding is still open.', { again: true }), USAGE.review);
  session('t-tokens-1', 'claude', 0, done('Picked them.'), USAGE.tokens1);
  refusedCheck('t-tokens-1-check', 70);
  session('t-tokens-2', 'claude', 100, done('Picked them again.'), USAGE.tokens2);
  refusedCheck('t-tokens-2-check', 170);
});

/** A run nobody priced: one Codex step, done. */
const FREE = 'r-free';
plantRun(
  root,
  FREE,
  JSON.stringify({
    id: FREE,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Nobody priced it',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(root, [{ name: 'plan', after: [], body: 'Plan it.', harness: 'codex', budget: 5 }]),
    steps: { plan: { taskId: 't-plan' } },
  }),
);
beforeEachTest(() => {
  session('t-plan', 'codex', 0, done('Planned it.'), USAGE.review);
});

/**
 * R2: past a budget on its own work. `palette` has `budget: 1`, and its one session cost $1.50 and signed off blocked with a question;
 * `lint` has `budget: 1`, and its one session cost $1.20 and was refused by its check. Each reads `over budget`, however it ended.
 */
const R2 = 'r-cost-own';
const PALETTE_NEEDS = 'Warm colours, or cool ones?';
plantRun(
  root,
  R2,
  JSON.stringify({
    id: R2,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Past a budget on its own work',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(root, [
      { name: 'palette', after: [], body: 'Pick a palette.', harness: 'claude', budget: 1 },
      { name: 'lint', after: [], body: 'Lint it.', harness: 'claude', budget: 1, check: 'npm test' },
    ]),
    steps: { palette: { taskId: 't-palette' }, lint: { taskId: 't-lint', check: { taskId: 't-lint-check' } } },
  }),
);
beforeEachTest(() => {
  session(
    't-palette',
    'claude',
    0,
    { outcome: 'blocked', summary: 'Two palettes drafted.', needs: PALETTE_NEEDS, artifacts: [] },
    { costUsd: 1.5 },
  );
  session('t-lint', 'claude', 0, done('Linted it.'), { costUsd: 1.2 });
  refusedCheck('t-lint-check', 70);
});

/**
 * R3: tries that share a session. `ask` has `budget: 3`, and its one session signed off blocked three times and was answered twice, its
 * turns costing $1.25, $1 and $0.90: no turn is near the cap, and together they are past it. `fix` was answered once, its turns costing
 * $2 and $0.50, then its check was run again, which ran no turn.
 */
const R3 = 'r-cost-shared';
plantRun(
  root,
  R3,
  JSON.stringify({
    id: R3,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Tries that share a session',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(root, [
      { name: 'ask', after: [], body: 'Ask.', harness: 'claude', budget: 3 },
      { name: 'fix', after: [], body: 'Fix it.', harness: 'claude', check: 'npm test' },
    ]),
    steps: {
      ask: {
        taskId: 't-ask',
        tries: [
          { taskId: 't-ask', cause: 'continue' },
          { taskId: 't-ask', cause: 'continue' },
        ],
      },
      fix: {
        taskId: 't-fix',
        check: { taskId: 't-fix-check-2' },
        tries: [
          { taskId: 't-fix', cause: 'continue' },
          { taskId: 't-fix', check: { taskId: 't-fix-check' }, cause: 'recheck' },
        ],
      },
    },
  }),
);
/** A session held open whose turns cost `usd`, each but the last answered by a person: every turn signs `closeout`. */
const heldSession = (taskId: string, usd: number[], closeout: object) => {
  Effect.runSync(engine().file({ id: taskId, brief: 'Do it.', cwd: '/code/app', harness: 'claude', holdOpen: true }));
  usd.forEach((costUsd, turn) => {
    if (turn) Effect.runSync(engine().answer(taskId, 'Go on.'));
    standIn().settle(taskId, 'input-required', {
      closeout,
      exitCode: 0,
      usage: { costUsd, cacheReadTokens: 1000, cacheWriteTokens: 100, uncachedTokens: 10, peakContextTokens: 500 },
    });
  });
};
beforeEachTest(() => {
  heldSession('t-ask', [1.25, 1, 0.9], { outcome: 'blocked', summary: 'Asked.', needs: 'Which one?', artifacts: [] });
  heldSession('t-fix', [2, 0.5], { outcome: 'blocked', summary: 'Asked.', needs: 'Which one?', artifacts: [] });
  refusedCheck('t-fix-check', 70);
  refusedCheck('t-fix-check-2', 170);
});

const record = runText(root, R) ?? '';

/** The run object `GET /api/runs/:id` answers. */
const detail = async (id = R) => objectOf(app(), id);
/** What the RunList (`GET /api/runs`) says of `id` (`status`). */
const summary = async (id = R) => (await listedOf(app(), id)).status;
const decision = async (id = R) => (await (await app().request(`/api/runs/${id}/decision`)).json()) as RunDecision;
type Refused = Status;

/** What the board sends, through vite's proxy: JSON, same-origin, and Host rewritten to the api's. */
const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};
const post = (route: string, body: unknown, headers: Record<string, string> = BOARD) =>
  app().request(route, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const askTry = (step: string, body: unknown, headers?: Record<string, string>, run = R) =>
  post(`/api/namespaces/default/runs/${run}/steps/${step}/retry`, body, headers);
/** A round of `step`'s loop as the board asks it: `POST …/steps/:step/retry` with `"round": true`, beside the rest of `how`. */
const askRound = ({ step = 'review', ...how }: { step?: string; budget?: unknown; round?: unknown }, run = R) =>
  post(`/api/namespaces/default/runs/${run}/steps/${step}/retry`, { mode: 'continue', round: true, ...how });

/** Nothing was written: no ask, and the run's record as it was. */
const nothingWritten = (why: string) => {
  assert.equal(askNames(root, R).length, 0, `no ask: ${why}`);
  assert.equal(runText(root, R) ?? '', record, `the run's record untouched: ${why}`);
};

/** The class of what the package's `retryRun` refuses `how` for, given the harness's word as `nemia retry` gives it. */
const retryRefuses = async (step: string, how: RetryHow, run = R) => {
  try {
    await runWith(engine(), retryRun(run, step, how, { stopBlocked: true }));
  } catch (err) {
    return (err as { _tag: string })._tag;
  }
  return assert.fail(`retry() asked for ${step} (${JSON.stringify(how)}), and should have refused`);
};

/** The class of what the package's `roundRun` refuses, which is what `nemia retry --round` prints. */
const roundRefuses = async (step: string | undefined, budget: number | undefined) => {
  try {
    await runWith(engine(), roundRun(R, step, budget));
  } catch (err) {
    return (err as { _tag: string })._tag;
  }
  return assert.fail(`round() asked for ${step ?? 'the loop'} (budget ${budget}), and should have refused`);
};

/** `usedLines`' two lines, without their labels: what `nemia decide` prints beside a check. */
const wordsOf = (usage: object) => usedLines(usage).map((line) => line.replace(/^\w+\s+/, ''));

describe("a raise the package refuses, by POST …/retry of a try and of a round: its status, the facts its words name, the verb's own words — and nothing written", () => {
  test("REFUSED at shipped defaults: a try's budget not above zero — 0, below it — is a 422 in `nemia retry --budget`'s words, one that is no number a 400 naming `budget`; a budget on a recheck a 422", async () => {
    for (const budget of [0, -1]) {
      const how: RetryHow = { mode: 'continue', budget };
      const res = await askTry('tokens', how);
      assert.equal(res.status, 422, String(budget));
      assert.equal(((await res.json()) as Refused).reason, 'Invalid', String(budget));
    }
    for (const budget of ['five', '5', null]) {
      const res = await askTry('tokens', { mode: 'continue', budget });
      assert.equal(res.status, 400, JSON.stringify(budget));
      const field = causeOf(await res.json())?.field;
      assert.ok(field?.startsWith('payload.budget'), `${JSON.stringify(budget)}: ${field}`);
    }

    const recheck: RetryHow = { mode: 'recheck', budget: 5 };
    const rechecked = await askTry('tokens', recheck);
    assert.equal(rechecked.status, 422);
    assert.equal(((await rechecked.json()) as Refused).reason, 'Invalid');
    nothingWritten('a budget that is not an amount');
  });
  test("REFUSED at shipped defaults: a try's raise not above what the step has cost, none, or of a step not held on its try, is the class `retryRefusal` refuses with", async () => {
    const refusals: RetryHow[] = [{ mode: 'continue', budget: 4 }, { mode: 'fresh', budget: 4.25 }, { mode: 'continue' }];
    for (const how of refusals) {
      const res = await askTry('tokens', how);
      assert.equal(res.status, 409, JSON.stringify(how));
      assert.equal(
        ((await res.json()) as Refused).reason,
        await retryRefuses('tokens', how),
        `${JSON.stringify(how)}: retryRefusal's class`,
      );
    }
    const implement = await askTry('implement', { mode: 'continue', budget: 5 });
    assert.equal(implement.status, 409, "a raise of a step that is not held on its try: implement goes again with review's round");
    assert.equal(((await implement.json()) as Refused).reason, await retryRefuses('implement', { mode: 'continue', budget: 5 }));
    nothingWritten('a raise the package refuses');
  });
  test("REFUSED at shipped defaults: a round's budget not above zero is a 422 in `nemia retry --round --budget`'s words; a word for it, a round that is not `true`, and a body that is no object, are 400s", async () => {
    const zero = await askRound({ budget: 0 });
    assert.equal(zero.status, 422);
    assert.equal(((await zero.json()) as Refused).reason, 'Invalid');
    assert.equal(await roundRefuses(undefined, 0), 'Conflict', "the package's own class, which the api answers as Invalid");
    const word = await askRound({ step: 'review', budget: 'five' });
    assert.equal(word.status, 400);
    assert.ok(
      (
        (await word.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }
      ).details?.causes?.[0]?.field?.startsWith('payload.budget'),
    );
    const notTrue = await askRound({ round: 'yes' });
    assert.equal(notTrue.status, 400);
    assert.ok(
      (
        (await notTrue.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }
      ).details?.causes?.[0]?.field?.startsWith('payload.round'),
    );
    assert.equal((await post(`/api/namespaces/default/runs/${R}/steps/review/retry`, ['review'])).status, 400, 'a list is no body');
    nothingWritten('a round body that is not one');
  });
  test("REFUSED at shipped defaults: a round's raise not above what the loop's steps have cost, none, or a step with no loop, is a 409 in `roundAsk`'s words; a run or step not there a 404", async () => {
    const refusals: Array<[string, number | undefined]> = [
      ['review', 2],
      ['review', undefined],
      ['tokens', 5],
    ];
    for (const [step, budget] of refusals) {
      const res = await askRound({ step, ...(budget !== undefined ? { budget } : {}) });
      assert.equal(res.status, 409, `${step} ${budget}`);
      assert.equal(((await res.json()) as Refused).reason, await roundRefuses(step, budget));
    }
    const noStep = await askRound({ step: 'deploy', budget: 5 });
    assert.equal(noStep.status, 404);
    assert.deepEqual(((await noStep.json()) as Refused).details, {
      kind: 'Run',
      name: R,
      causes: [{ reason: 'FieldValueNotFound', field: 'params.step' }],
    });
    const noRun = await askRound({ budget: 5 }, 'r-nope');
    assert.equal(noRun.status, 404);
    assert.deepEqual(((await noRun.json()) as Refused).details, { kind: 'Run', name: 'r-nope' });
    nothingWritten('a round the package refuses');
  });
});

describe('a run whose steps went over their budgets: what each try cost, the steps held on their caps on the list, the detail and the decision, nothing offered once pruned — then raised, a try and a round', () => {
  const s = story(test);
  s.test(
    "a measured try's cost is on the detail — the engine's costUsd, apiMs and toolMs beside `nemia decide`'s words — an unmeasured one is null, never 0, and the run's total is `nemia get runs`'s",
    async () => {
      const run = await detail();
      const clock = await timelineOf(app(), R);
      const triesOf = (name: string) => clock.steps.find((x) => x.name === name)!.tries;
      const tokens = stepOf(run, 'tokens');
      const [used, cost] = wordsOf(USAGE.tokens2);
      assert.deepEqual(tokens.used, {
        usage: USAGE.tokens2,
        used,
        cost,
        costUsd: 2.5,
        apiMs: 420_000,
        toolMs: 31_000,
        read: null,
        peak: null,
        rebuilt: 0,
      });
      assert.equal(cost, '$2.50');
      assert.match(used, / · api 7m00s · tools 31s$/);
      assert.deepEqual(
        triesOf('tokens').map((t) => [t.used?.costUsd, t.used?.cost]),
        [
          [1.75, '$1.75'],
          [2.5, '$2.50'],
        ],
        "each try's session on the clock, with what it cost: the try before the current one too",
      );

      const review = stepOf(run, 'review');
      assert.deepEqual(
        review.used,
        {
          usage: USAGE.review,
          used: wordsOf(USAGE.review)[0],
          cost: 'not measured',
          costUsd: null,
          apiMs: null,
          toolMs: null,
          read: null,
          peak: null,
          rebuilt: 0,
        },
        'Codex priced nothing: null, and not measured, never 0, nor $0.00',
      );
      assert.deepEqual(
        triesOf('review').map((t) => [t.used?.costUsd, t.used?.apiMs, t.used?.toolMs, t.used?.cost]),
        [
          [null, null, null, 'not measured'],
          [null, null, null, 'not measured'],
        ],
      );
      assert.equal(review.spent, null, 'no try of it was measured: nothing spent is not $0');

      assert.deepEqual(
        tokens.spent,
        { usd: 4.25, measured: 2, unmeasured: 0, said: '$4.25' },
        "what every try cost together, each session once, as nemia get runs puts it beside the step's word",
      );
      assert.equal(stepOf(run, 'implement').spent?.said, '$2.10');

      const words = await runWith(engine(), list(engine(), runsNow(root).runs.read(R)));
      assert.ok(run.status.cost);
      const { usd, ...total } = run.status.cost;
      assert.deepEqual(
        total,
        { measured: 4, unmeasured: 2, said: '≥$6.35' },
        "the run's: every step's tries, ≥ since two of review's sessions have no cost on them",
      );
      assert.ok(Math.abs(usd - 6.35) < 1e-9, String(usd));
      assert.equal(run.status.cost.said, words.cost, "as nemia get runs says it on the run's line");
      assert.deepEqual((await summary()).cost, run.status.cost, 'the list carries it too');
      assert.deepEqual(
        clock.rounds.map((r) => [r.round, r.cost?.said, r.cost?.measured, r.cost?.unmeasured]),
        [
          [1, '≥$1.20', 1, 1],
          [2, '≥$0.90', 1, 1],
        ],
        "on the timeline's totals: each round's sessions",
      );
      assert.deepEqual(clock.run.cost, run.status.cost, "and the run's");

      const free = await detail(FREE);
      assert.equal(free.status.cost, null, 'a run nobody priced has no cost on either endpoint, and neither has its step: null, never 0');
      assert.equal((await summary(FREE)).cost, null);
      assert.equal((await timelineOf(app(), FREE)).run.cost, null);
      const plan = stepOf(free, 'plan');
      assert.deepEqual([plan.spent, plan.used?.costUsd, plan.used?.cost], [null, null, 'not measured']);
      assert.deepEqual(
        plan.budget,
        { usd: 5, said: '$5', of: null, over: false },
        'its cap is there, and what it cost of it is not known: no of',
      );
      assert.equal(
        (await runWith(engine(), list(engine(), runsNow(root).runs.read(FREE)))).cost,
        undefined,
        '`nemia get runs` prints no cost for it either',
      );
    },
  );
  s.test(
    "a step over its budget, on the list and on the detail, in `nemia get runs`'s words — waiting on you, and moving nothing — with its cap, what it has cost of it, and the raise the package takes",
    async () => {
      const words = await runWith(engine(), list(engine(), runsNow(root).runs.read(R)));
      const listed = await summary();
      const statuses = ['over budget $2.10 of $2', 'over budget — implement $2.10 of $2', 'over budget $4.25 of $3'];
      assert.deepEqual(
        listed.steps.map((s) => s.message),
        statuses,
      );
      assert.deepEqual(
        listed.steps.map(({ name, message, note }) => ({ name, message, note })),
        words.steps.map(({ name, message, note }) => ({ name, message, note: note ?? null })),
      );
      assert.deepEqual(listed.waitingOnYou, ['implement', 'review', 'tokens']);
      assert.deepEqual(listed.waitingOnYou, words.waitingOnYou);
      assert.equal(listed.moving, false, 'the run files nothing more for a step past its cap on its own word');

      const run = await detail();
      assert.deepEqual(
        run.status.steps.map((s) => s.message),
        statuses,
      );
      assert.deepEqual(run.status.waitingOnYou, listed.waitingOnYou);
      const [implement, review, tokens] = ['implement', 'review', 'tokens'].map((name) => stepOf(run, name));
      assert.deepEqual(tokens.budget, { usd: 3, said: '$3', of: '$4.25 of $3', over: true });
      assert.deepEqual(implement.budget, { usd: 2, said: '$2', of: '$2.10 of $2', over: true });
      assert.equal(review.budget, null, 'review has no `budget:`');
      assert.deepEqual(
        tokens.raise,
        { by: 'retry', above: 4.25, said: '$4.25', modes: ['continue', 'fresh', 'recheck'], own: 'failed (check)' },
        'tokens is raised with its try, in the ways the package takes it, its check again among them, which needs no raise, and with how it ended on its own work',
      );
      assert.ok(review.raise);
      const { above, ...byRound } = review.raise;
      assert.deepEqual(
        byRound,
        { by: 'round', said: '$2.10', modes: [], own: null },
        "review's loop is raised with its round, above what implement has cost",
      );
      assert.ok(Math.abs(above - 2.1) < 1e-9, String(above));
      assert.equal(implement.raise, null, "implement goes again only with review's round");
    },
  );
  s.test(
    "the decision says what `nemia decide` says of steps held on their budget — the OVER BUDGET line, the run's cost — and offers the raise, a try's and a round's",
    async () => {
      const said = await runWith(engine(), decideRun(R));
      const res = await app().request(`/api/runs/${R}/decision`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as RunDecision;
      assert.ok('overBudget' in body, JSON.stringify(body));
      assert.ok(body.overBudget);
      assert.equal(body.overBudget, said.overBudgetLine);
      assert.ok(
        body.overBudget.startsWith(
          'OVER BUDGET, waiting on you: implement ($2.10 of $2), review (held: its round would file implement again, which has cost $2.10 of its $2 budget), tokens ($4.25 of $3)',
        ),
        body.overBudget,
      );
      assert.equal(body.cost, said.runCost[0].replace(/^cost\s+/, ''));
      assert.equal(body.cost, 'run $6.35 measured · 2 sessions not measured');
      assert.deepEqual(
        body.blockers?.map((x) => [x.step, x.blocker.remedies.flatMap((r) => ('acts' in r ? r.acts.map((act) => act.line) : []))[0]]),
        [
          ['review', `nemia retry ${R} review --round --budget '<amount>'`],
          ['tokens', `nemia retry ${R} tokens --budget '<amount>'`],
        ],
      );
    },
  );
  s.test(
    "once pruned, steps over their budget are still offered their raise and nobody is asked: the decision's OVER BUDGET line is `nemia decide`'s, and a raise takes the mark back",
    async () => {
      const pruned = { at: '2026-09-15T07:00:00.000Z', worktrees: [] };
      plantMarker(root, R, 'pruned', JSON.stringify(pruned));
      try {
        const said = await runWith(engine(), decideRun(R));
        const body = await decision();
        assert.ok('overBudget' in body, JSON.stringify(body));
        assert.equal(body.overBudget, said.overBudgetLine, 'one function says it, for `nemia decide` and for the board');
        assert.doesNotMatch(body.overBudget, /waiting on you/);
        assert.ok(
          body.blockers?.some((x) => x.step === 'tokens'),
          JSON.stringify(body.blockers),
        );

        const run = await detail();
        assert.deepEqual(
          run.status.pruned,
          {
            ...pruned,
            artifacts: null,
            said: `${prunedWords(pruned)}; ${prunedKept(pruned)}`,
          },
          'the marker nemia prune --unmerged writes beside the record, which nothing removes: taken back, so what follows reads R as it was',
        );
        assert.deepEqual(run.status.waitingOnYou, []);
        assert.ok(stepOf(run, 'tokens').raise, 'the step carries its raise');
        nothingWritten('reading a pruned run asks for nothing');

        const res = await askTry('tokens', { mode: 'continue', budget: 5 });
        assert.equal(res.status, 202, await res.clone().text());
        assert.equal((await detail()).status.pruned, null, 'the raise took the mark back');
      } finally {
        dropMarker(root, R, 'pruned');
        for (const name of askNames(root, R)) dropAsk(root, R, name);
      }
    },
  );
  s.test(
    "a raise as the board sends it is the package's ask: a try's and a round's, 202, the budget on the ask and nothing else written — and the step waits on nobody",
    async () => {
      const res = await askTry('tokens', { mode: 'continue', budget: 5 });
      assert.equal(res.status, 202, await res.clone().text());
      assert.deepEqual(await res.json(), { try: 3, file: askWhere(root, R, { of: 'try', step: 'tokens', n: 3 }), stopFirst: false });
      const { at: when, ...written } = JSON.parse(askText(root, R, retryAsk('tokens', 3)) ?? '');
      assert.deepEqual(written, { step: 'tokens', try: 3, mode: 'continue', budget: 5, actor: SEATED }, 'the ask, and who asked it');
      assert.ok(!Number.isNaN(Date.parse(when)), when);

      const rounded = await askRound({ step: 'review', budget: 3 });
      assert.equal(rounded.status, 202, await rounded.clone().text());
      assert.deepEqual(await rounded.json(), {
        step: 'review',
        round: 3,
        budget: 3,
        file: askWhere(root, R, { of: 'round', step: 'review', n: 3 }),
      });
      const { at: roundWhen, ...roundWritten } = JSON.parse(askText(root, R, roundAsk('review', 3)) ?? '');
      assert.deepEqual(roundWritten, { step: 'review', round: 3, budget: 3, actor: SEATED });
      assert.ok(!Number.isNaN(Date.parse(roundWhen)), roundWhen);
      assert.equal(runText(root, R) ?? '', record, "the api wrote nothing of the run's record");

      const words = await runWith(engine(), list(engine(), runsNow(root).runs.read(R)));
      const run = await detail();
      assert.deepEqual(
        run.status.steps.map(({ name, note }) => ({ name, note })),
        words.steps.map(({ name, note }) => ({ name, note: note ?? null })),
        'as nemia get runs has them: notes beside the steps',
      );
      assert.equal(stepOf(run, 'tokens').note, 'try 3 asked (--continue, --budget 5) — the next tick files it');
      assert.equal(stepOf(run, 'review').note, 'round 3 asked (nemia retry --round --budget 3) — the next tick files implement');
      assert.deepEqual(run.status.waitingOnYou, words.waitingOnYou);
      assert.ok(
        !run.status.waitingOnYou.includes('tokens') && !run.status.waitingOnYou.includes('review'),
        run.status.waitingOnYou.join(', '),
      );
      for (const name of askNames(root, R)) dropAsk(root, R, name);
    },
  );
});

describe('steps past their budget on their own work: one that signed off blocked is answered with its raise on the same ask — refused without one, or below the spend — and one refused by its check is rechecked with neither, as `nemia decide` offers them', () => {
  beforeAll(() => {
    const t = teardowns();
    return t.end;
  });
  const s = story(test);
  const answer = 'Warm ones.';
  s.test(
    'each reads over budget however it ended, waiting on you, offered the raise in the ways its end takes a try, and `nemia decide` answers the blocked one with the raise and the answer on one ask',
    async () => {
      const run = await detail(R2);
      const [palette, lint] = ['palette', 'lint'].map((name) => stepOf(run, name));
      assert.deepEqual(
        [palette.message, lint.message],
        ['over budget $1.50 of $1', 'over budget $1.20 of $1'],
        'how it ended is on the raise',
      );
      assert.deepEqual(run.status.waitingOnYou, ['palette', 'lint']);
      assert.deepEqual(palette.raise, { by: 'retry', above: 1.5, said: '$1.50', modes: ['continue', 'fresh'], own: 'blocked' });
      assert.deepEqual(lint.raise, {
        by: 'retry',
        above: 1.2,
        said: '$1.20',
        modes: ['continue', 'fresh', 'recheck'],
        own: 'failed (check)',
      });
      assert.equal(palette.needs, PALETTE_NEEDS, "its question is still the closeout's");
      const { commands } = await runWith(engine(), decideRun(R2));
      assert.equal(
        commands.find((c) => c.label === 'answer')?.command,
        `nemia retry ${R2} palette --message '<answer>' --budget '<amount>'`,
        'nemia decide: the raise and the answer on one ask',
      );
    },
  );
  s.test(
    "REFUSED at shipped defaults: its answer without a raise, or with one not above the spend, is a 409 in `retryRefusal`'s words, and nothing is written",
    async () => {
      const refusals: RetryHow[] = [
        { mode: 'continue', message: answer },
        { mode: 'fresh', message: answer, budget: 1.5 },
      ];
      for (const how of refusals) {
        const res = await askTry('palette', how, BOARD, R2);
        assert.equal(res.status, 409, JSON.stringify(how));
        assert.equal(((await res.json()) as Refused).reason, await retryRefuses('palette', how, R2));
      }
      assert.equal(askNames(root, R2).length, 0, 'nothing is written on a refusal');
    },
  );
  s.test('the answer and the raise, as the board sends them, are one ask, 202; the refused check is rechecked with no budget', async () => {
    const answered = await askTry('palette', { mode: 'continue', budget: 2, message: answer }, BOARD, R2);
    assert.equal(answered.status, 202, await answered.clone().text());
    assert.deepEqual(await answered.json(), { try: 2, file: askWhere(root, R2, { of: 'try', step: 'palette', n: 2 }), stopFirst: false });
    const { at: when, ...written } = JSON.parse(askText(root, R2, retryAsk('palette', 2)) ?? '');
    assert.deepEqual(
      written,
      { step: 'palette', try: 2, mode: 'continue', message: answer, budget: 2, actor: SEATED },
      'one ask, the next try filed with it, and who asked it',
    );
    assert.ok(!Number.isNaN(Date.parse(when)), when);

    const rechecked = await askTry('lint', { mode: 'recheck' }, BOARD, R2);
    assert.equal(rechecked.status, 202, await rechecked.clone().text());
    assert.deepEqual(await rechecked.json(), { try: 2, file: askWhere(root, R2, { of: 'try', step: 'lint', n: 2 }), stopFirst: false });
    const { at: _, ...recheck } = JSON.parse(askText(root, R2, retryAsk('lint', 2)) ?? '');
    assert.deepEqual(
      recheck,
      { step: 'lint', try: 2, mode: 'recheck', actor: SEATED },
      'no budget: a recheck files no session to spend it',
    );
  });
  s.test('both read their asks in notes, as `nemia get runs` has them until the tick files them, and neither is waited on', async () => {
    const words = await runWith(engine(), list(engine(), runsNow(root).runs.read(R2)));
    const after = await detail(R2);
    assert.deepEqual(
      after.status.steps.map(({ name, note }) => ({ name, note })),
      words.steps.map(({ name, note }) => ({ name, note: note ?? null })),
      'as nemia get runs has them: notes beside the steps',
    );
    assert.deepEqual(after.status.waitingOnYou, [], 'and neither waited on');
    assert.deepEqual(after.status.waitingOnYou, words.waitingOnYou);
    for (const name of askNames(root, R2)) dropAsk(root, R2, name);
  });
});

describe('tries that share a session: each says what it cost itself, and the step is held to its cap on what they cost together', () => {
  test("the served timeline gives each turn's try its own cost and run time and a recheck's none, with whose session it is; the run read every turn", async () => {
    const { steps } = await timelineOf(app(), R3);
    const costs = steps.map(({ name, tries }) => [name, tries.map((t) => [t.sessionOf, t.used?.costUsd ?? null])]);
    assert.deepEqual(costs, [
      [
        'ask',
        [
          [null, 1.25],
          [1, 1],
          [1, 0.9],
        ],
      ],
      [
        'fix',
        [
          [null, 2],
          [1, 0.5],
          [1, null],
        ],
      ],
    ]);
    assert.equal(steps[1].tries[2].used, null, 'a recheck ran no turn: nothing of it, rather than not measured');
    assert.deepEqual(
      steps.map(({ tries }) => tries.map((t) => t.ran === null)),
      [
        [false, false, false],
        [false, false, true],
      ],
    );
    for (const { name, tries } of steps)
      assert.equal(
        tries.reduce((ms, t) => ms + (t.ran?.ms ?? 0), 0),
        tries[0].session?.ranMs,
        `${name}'s tries add up to its session`,
      );
    const run = await detail(R3);
    assert.match(run.status.read?.said ?? '', /^read 5k · wrote 500/, 'five turns, each once');
    assert.equal(stepOf(run, 'fix').used?.costUsd, 0.5, 'the current try, rechecked, is the last turn of its session');
    assert.equal(stepOf(run, 'fix').spent?.usd, 2.5);
  });
  test('REFUSED: a step answered twice, no turn of it at the cap and all of them past it, is over budget, though its `used` is its last turn alone', async () => {
    const ask = stepOf(await detail(R3), 'ask');
    assert.equal(ask.used?.costUsd, 0.9);
    assert.equal(ask.spent?.usd, 3.15);
    assert.equal(ask.budget?.over, true);
    assert.equal(ask.reason, 'OverBudget');
    assert.equal(ask.raise?.above, 3.15, 'and a raise is asked above what every try spent');
    const res = await askTry('ask', { mode: 'continue', budget: 2, message: 'The first.' }, BOARD, R3);
    assert.equal(res.status, 409, 'a raise above the last turn and below the three is refused');
    assert.equal(askNames(root, R3).length, 0);
  });
});
