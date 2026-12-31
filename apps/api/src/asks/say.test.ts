/**
 * A person's words to a step's running session over HTTP: POST /api/namespaces/:namespace/runs/:runId/steps/:step/say, which calls the
 * package's `sayRun` — `nemia say`'s own — and the `said` on the step's detail, read back off the engine.
 *
 * On the stand-ins: the runtime's test engine, its tasks filed and moved by hand, and the test place, under the run records this file
 * seeds. One engine for the file, since its runs are seeded as it loads and its tests read them in turn. The tasks: `t-implement`, at
 * work; `t-settled`, ran once and signed off; and `t-cancelled`, the cancelled run's step, at work: only the run's mark refuses it. What
 * the harness does with the words is the runtime's to prove.
 *
 * One table of what the route refuses, nothing said and nothing written — each 409 equal to what `sayRun` says itself — then the story
 * of a person's words handed to a working session and read back on the step; then who says them: a session by its token, an agent by
 * a standing token the person minted for it, the person by theirs, and the refusal of words that say they are from an agent.
 */
import { root, userToken } from '../../test/harness.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { Effect } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import {
  keepSteps,
  storeRows,
  plantMarker,
  plantRun,
  runFolderNames,
  runIds,
  runRows,
  runsNow,
  runText,
  testPlace,
} from 'agent-orchestrator/testing';
import type { Said } from 'agent-orchestrator';
import type { Status, RunSaid } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor, runOver } from '../../test/placed.ts';
import { listedOf, objectOf } from '../../test/run-reads.ts';
import { list, OWNER, sayRun, TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { story } from 'test-kit/checkpoints';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const runWith = runOver(() => stand().layer);
const app = eachTest(() => appOver(standIn(), stand()));

const T0 = Date.parse('2026-09-14T06:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
/** A Claude Code task filed and left in `phase`, with `closeout` where it ended. */
const task = (taskId: string, phase: Parameters<ReturnType<typeof testEngine>['settle']>[1], closeout?: object) => {
  Effect.runSync(engine().file({ id: taskId, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle(taskId, phase, closeout ? { exitCode: 0, closeout } : undefined);
};

const R = 'r-say';
const C = 'r-say-cancelled';
const Q = 'r-say-queued';
beforeEachTest(() => {
  task('t-implement', 'working');
  task('t-settled', 'succeeded', { outcome: 'done', summary: 'Done.', needs: null, artifacts: [] });
  task('t-cancelled', 'working');
  Effect.runSync(engine().file({ id: 't-queued', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
});

const record = (id: string, steps: Record<string, { taskId: string | null }>) =>
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Say something to it',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      stepsFiles: keepSteps(
        root,
        Object.keys(steps).map((name) => ({ name, after: [], body: `${name} it.` })),
      ),
      steps,
    }),
  );
record(R, { implement: { taskId: 't-implement' }, settled: { taskId: 't-settled' }, review: { taskId: null } });
record(C, { implement: { taskId: 't-cancelled' } });
record(Q, { implement: { taskId: 't-queued' } });
plantMarker(root, C, 'cancelled', at(5));

/** What the board sends, through vite's proxy: JSON, same-origin, and Host rewritten to the api's. */
const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

const sayTo = (step: string, body: unknown, headers: Record<string, string> = BOARD, run = R) =>
  app().request(`/api/namespaces/default/runs/${run}/steps/${step}/say`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** Every file the api could have written, the runs' records and marks, and every word the engine was asked to say. */
const written = () => ({
  files: Object.fromEntries(
    runFolderNames(root)
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(root, 'runs', f), 'utf8')]),
  ),
  records: Object.fromEntries(
    Object.entries(storeRows(root)).filter(([table]) => !['runs', 'labels', 'changes', 'store_revision'].includes(table)),
  ),
  runs: Object.fromEntries(runIds(root).map((id) => [id, runRows(root, id)])),
  said: [...standIn().said],
});

/** The class of what the package's `sayRun` refuses the words for, which is what `nemia say` prints. */
const sayRefuses = async (step: string, text: string, run = R) => {
  try {
    await runWith(engine(), sayRun(run, step, text, { caller: OWNER }));
  } catch (err) {
    return (err as { _tag: string })._tag;
  }
  return assert.fail(`say() took ${JSON.stringify(text)} for ${run} ${step}, and should have refused`);
};

/** The steps of the run object of `id` (`GET /api/runs/:id`, `status.steps`). */
const detailSteps = async (id = R) => (await objectOf(app(), id)).status.steps;

/** The reason each status of a refusal answers with. */
const REASON = { 404: 'NotFound', 409: 'Conflict', 422: 'Invalid' } as const;

/** The Status a refused request answered with, at its status `status` and that status's reason. */
const refusedWith = async (res: Response, status: keyof typeof REASON, said: string) => {
  assert.equal(res.status, status, said);
  const body = (await res.json()) as Status;
  assert.equal(body.reason, REASON[status], said);
  return body;
};

describe('POST …/say: what it refuses — JSON that is not the words, words the package will not hand on, a run or step not there — nothing said, nothing written', () => {
  let before!: { files: { [k: string]: string }; said: { taskId: string; text: string }[] };
  beforeAll(async () => {
    await detailSteps();
    before = written();
  });
  test('REFUSED at shipped defaults: a body `RunSay` does not read is a 400, naming `text`', async () => {
    const bodies: Array<[unknown, string]> = [
      ['Widen the scope to apps/api too.', 'payload'],
      [['Widen the scope'], 'payload'],
      [{}, 'payload.text'],
      [{ text: 42 }, 'payload.text'],
      [{ message: 'Widen the scope' }, 'payload.text'],
    ];
    for (const [body, field] of bodies) {
      const res = await sayTo('implement', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      const said = (await res.json()) as {
        details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean };
      };
      assert.ok(said.details?.causes?.[0]?.field?.startsWith(field), `${JSON.stringify(body)} names ${field}: ${JSON.stringify(said)}`);
    }
    assert.deepEqual(written(), before, 'nothing written');
  });
  test("REFUSED at shipped defaults: empty words (the engine's sentence, a 422), a settled step, a cancelled run (409s) — in the package's words and the engine's, verbatim, as `nemia say` prints them", async () => {
    const cases: Array<[string, string, string, 409 | 422]> = [
      [R, 'implement', '', 422],
      [R, 'implement', ' \n\t', 422],
      [R, 'settled', 'Widen the scope.', 409],
      [C, 'implement', 'Widen the scope.', 409],
    ];
    for (const [run, step, text, status] of cases) {
      const error = await refusedWith(await sayTo(step, { text }, BOARD, run), status, `${run} ${step} ${JSON.stringify(text)}`);
      assert.equal(error.reason, await sayRefuses(step, text, run), "the package's class, as `nemia say` prints it");
    }
    assert.deepEqual(written(), before, 'nothing written');
  });
  test('no such run or step is a 404, naming it', async () => {
    const noRun = await refusedWith(await sayTo('implement', { text: 'Widen the scope.' }, BOARD, 'r-nope'), 404, 'no run');
    assert.deepEqual(noRun.details, { kind: 'Run', name: 'r-nope' });
    const noStep = await refusedWith(await sayTo('deploy', { text: 'Ship it.' }), 404, 'no step');
    assert.deepEqual(noStep.details, { kind: 'Run', name: 'r-say', causes: [{ reason: 'FieldValueNotFound', field: 'params.step' }] });
    assert.deepEqual(written(), before, 'nothing written');
  });
});

describe("a person's words to a working session: the package's `sayRun` hands them to the engine as given, and the step reads them on its detail, its note and the list, as `nemia get runs` words it", () => {
  let said!: Said | undefined;
  const s = story(test);
  const words = 'Widen the scope to apps/api too.\n\nAnd keep `--flag` as it is.';
  let records: Omit<ReturnType<typeof written>, 'said'> | undefined;
  s.test(
    "words as the board sends them are a 202 with the engine's entry — `at`, `attempt`, `text`, `after` — handed to the engine as given, once, and on the task",
    async () => {
      const { said: _said, ...stored } = written();
      records = stored;
      const res = await sayTo('implement', { text: words });
      assert.equal(res.status, 202, await res.clone().text());
      const answer = (await res.json()) as RunSaid;
      assert.deepEqual(Object.keys(answer).sort(), ['after', 'at', 'attempt', 'taskId', 'text', 'try']);
      assert.deepEqual([answer.attempt, answer.text, answer.after], [1, words, null], 'no transcript planted: no event to stand after');
      assert.deepEqual(
        [answer.taskId, answer.try],
        ['t-implement', 1],
        'the task and the try the words went to, as `nemia say` prints them',
      );
      assert.equal(new Date(answer.at).toISOString(), answer.at, 'the time the package recorded, an ISO time');
      assert.deepEqual(standIn().said, [{ taskId: 't-implement', text: words }], "the words handed to the engine's say, as given, once");
      const { taskId: _task, try: _try, kept: _kept, ...entry } = answer;
      said = { ...entry, by: 'owner, on harness', actor: { kind: 'user', user: 'owner', token: 'harness' } };
      assert.deepEqual(
        (await Effect.runPromise(engine().view('t-implement'))).state.said,
        [said],
        "the engine's record, with who said them",
      );
    },
  );
  s.test(
    "the entry is on the step's detail and in its note, `said to 1×`, as `nemia get runs` and the list word it; nothing else written",
    async () => {
      assert.ok(said);
      const steps = await detailSteps();
      const implement = steps.find((s) => s.name === 'implement')!;
      assert.deepEqual([implement.said, implement.note], [[said], 'said to 1×']);
      for (const other of steps.filter((s) => s.name !== 'implement'))
        assert.deepEqual(other.said, [], `${other.name}: nobody told it anything`);
      assert.equal(
        (await runWith(engine(), list(engine(), runsNow(root).runs.read(R)))).steps.find((s) => s.name === 'implement')!.note,
        'said to 1×',
        "`nemia get runs`'s words",
      );
      const summary = (await listedOf(app(), R)).status;
      assert.equal(summary.steps.find((s) => s.name === 'implement')!.note, 'said to 1×', 'and on the list');
      const { said: _now, ...stored } = written();
      assert.deepEqual(
        stored,
        records,
        "the runs' records untouched, and no file of the api's: the list recorded each run's status, as a process with no controller does",
      );
    },
  );
});

describe("who says words to a step: a session by its token as its agent, framed; an agent by a standing token as its agent, framed; the person's token as ever", () => {
  let token!: string;
  let asSession!: { authorization: string; 'content-type': string; 'sec-fetch-site': string; origin: string; host: string };
  let ops!: string;
  let asOperator!: { authorization: string; 'content-type': string; 'sec-fetch-site': string; origin: string; host: string };
  beforeAll(() => {
    const t = teardowns();
    token = Effect.runSync(
      Effect.gen(function* () {
        return yield* (yield* TokenDoor).tokens.mint({
          agent: 'implementer',
          holds: 'agent',
          factory: 'default',
          run: R,
          workflow: null,
          step: 'implement',
          attempt: 1,
          task: 't-implement',
        });
      }).pipe(Effect.provide(tokenDoorAt(root))),
    );
    asSession = { ...BOARD, authorization: `Bearer ${token}` };
    ops = userToken('say-ops', 'operator', 'edit');
    asOperator = { ...BOARD, authorization: `Bearer ${ops}` };
    return t.end;
  });
  const s = story(test);
  const operator = { kind: 'agent', name: 'operator' } as const;
  s.test("a live session's token: 202, its words framed under its agent, and the answer says who and the words", async () => {
    const res = await sayTo('implement', { text: 'Start with the parser.' }, asSession);
    assert.equal(res.status, 202, await res.clone().text());
    const said = (await res.json()) as Said & { from?: unknown; words?: string };
    assert.deepEqual([said.from, said.words], [{ kind: 'agent', name: 'implementer' }, 'Start with the parser.']);
    assert.deepEqual(standIn().said, [
      { taskId: 't-implement', text: 'The agent implementer writes, not the person: Start with the parser.' },
    ]);
    const implement = (await detailSteps()).find((x) => x.name === 'implement')!;
    assert.deepEqual(
      implement.said.map((x) => [x.from, x.words]),
      [[{ kind: 'agent', name: 'implementer' }, 'Start with the parser.']],
    );
  });
  s.test(
    'REFUSED: words that say they are from an agent are a 422 — from the person, a session or that agent itself; nothing said',
    async () => {
      await refusedWith(await sayTo('implement', { text: 'Cut it.', from: operator }), 422, 'the person naming operator');
      await refusedWith(await sayTo('implement', { text: 'Cut it.', from: operator }, asSession), 422, 'a session naming operator');
      await refusedWith(await sayTo('implement', { text: 'Cut it.', from: operator }, asOperator), 422, 'operator naming itself');
      assert.equal(standIn().said.length, 1, 'nothing said');
    },
  );
  s.test(
    "an agent's standing token is its own, under its name; the person's words stay as they were, a `from` naming them read no further",
    async () => {
      assert.equal((await sayTo('implement', { text: 'Cut it.' }, asOperator)).status, 202);
      const person = await sayTo('implement', { text: 'Widen it.', from: { kind: 'person' } });
      assert.deepEqual(Object.keys((await person.json()) as object).sort(), ['after', 'at', 'attempt', 'taskId', 'text', 'try']);
      assert.deepEqual(
        standIn()
          .said.slice(1)
          .map((x) => x.text),
        ['The agent operator writes, not the person: Cut it.', 'Widen it.'],
      );
    },
  );
});

test("words to a step not filed yet are kept for its first try, not delivered: the answer says `kept`, the engine is told nothing, and the run's record is untouched", async () => {
  const before = written();
  const res = await sayTo('review', { text: 'Look at the parser first.' });
  assert.equal(res.status, 202, await res.clone().text());
  const answer = (await res.json()) as { kept?: true; text: string; attempt: number; after: unknown };
  assert.deepEqual([answer.kept, answer.text, answer.attempt, answer.after], [true, 'Look at the parser first.', 1, null]);
  assert.deepEqual([...standIn().said], before.said, 'no session was told anything');
  assert.ok(before.runs[R]?.record !== undefined, 'the run has a record to keep');
  assert.equal(runText(root, R), before.runs[R]?.record, "the run's record untouched: the words are kept beside it");
  assert.deepEqual(
    runsNow(root)
      .runs.read(R)
      .saidBefore?.review?.map((w) => w.text),
    ['Look at the parser first.'],
    'read back composed onto the run',
  );
  assert.deepEqual(
    (await detailSteps()).find((s) => s.name === 'review')?.said.map(({ at: _at, by: _by, ...said }) => said),
    [
      {
        attempt: 1,
        text: 'Look at the parser first.',
        after: null,
        ahead: true,
        actor: { kind: 'user', user: 'owner', token: 'harness' },
      },
    ],
    'a new read of the run serves them on the step, with who said them',
  );
});

test("words to a step filed whose session has not begun are kept on its task: the answer says `kept` with that task, and the step's detail serves them under who said them", async () => {
  const res = await sayTo('implement', { text: 'Bound the page size.' }, BOARD, Q);
  assert.equal(res.status, 202, await res.clone().text());
  const answer = (await res.json()) as { kept?: true; text: string; try: number; taskId: string | null };
  assert.deepEqual([answer.kept, answer.text, answer.try, answer.taskId], [true, 'Bound the page size.', 1, 't-queued']);
  const said = (await detailSteps(Q)).find((s) => s.name === 'implement')?.said ?? [];
  assert.deepEqual(
    said.map((one) => [one.text, one.ahead, one.actor]),
    [['Bound the page size.', true, { kind: 'user', user: 'owner', token: 'harness' }]],
  );
});
