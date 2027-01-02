/**
 * A gate on the board: a step's handoff that waits for a person, as the api carries it — `gates` and each step's `gate` on a run's detail,
 * the need `approve <step>` on the list and the detail — and POST /api/namespaces/:namespace/runs/:runId/steps/:step/approve, which
 * approves the step as `nemia approve` does, through the package's `approveRun`, refused in the package's words. Sending a step back from
 * its gate is POST …/retry with words, as `nemia retry --message` is. A gate whose step asks questions as data is answered with `answers`
 * on either: checked against the questions its current closeout asks, and written in the package's words (`approvedAnswerText`,
 * `answerText`).
 *
 * One table of what the route refuses, with nothing written, then two stories: a person approving a gate, and a person sending a step
 * back from it. The refusals' words are the package's, relayed whole (proven once, `test/refusal.test.ts`): a row reads the status and
 * the facts the words name.
 *
 * On the stand-ins: the runtime's test engine, each task filed and moved by hand (`engine().settle`), and the test place, under
 * the run records this file seeds. Each 409 is asserted equal to what the package's verb says itself. The table runs first: the
 * stories write beside the runs, and what they write stays.
 */
import { root, SEATED } from '../../test/harness.ts';
import { actorWords, type Decidable, type RunApproved, type RunAsked, type Status } from 'objects';
import { closeoutOf, listedOf, objectOf, stepOf } from '../../test/run-reads.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { approveRun, list, retryRun } from 'agent-orchestrator';
import { answerText, approvedAnswerText, onYouWords, type Question } from 'agent-orchestrator/run';
import { parseWorkflow } from 'agent-orchestrator/workflow';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import {
  approvalAsk,
  askNames,
  askText,
  askWhere,
  keepSteps,
  plantCard,
  plantMarker,
  plantRun,
  retryAsk,
  runsNow,
  runText,
  testPlace,
} from 'agent-orchestrator/testing';
import { appOver, beforeEachTest, eachTest, engineFor, runOver } from '../../test/placed.ts';
import { story } from 'test-kit/checkpoints';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const runWith = runOver(() => stand().layer);
const app = eachTest(() => appOver(standIn(), stand()));

const T0 = Date.parse('2026-09-16T21:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
/** A step's task that ran once on Codex and signed off with `closeout`. */
const signedOff = (taskId: string, closeout: object) => {
  Effect.runSync(engine().file({ id: taskId, brief: 'Do it.', cwd: '/code/app', harness: 'codex' }));
  standIn().settle(taskId, 'succeeded', { exitCode: 0, closeout });
};

const PLAN = { outcome: 'done', summary: '## The plan\n\n- parse the flag\n- store it', needs: null, artifacts: [] };

/**
 * A run of `plan → implement → review`, started `--gate plan`, whose plan signed off: it waits at its gate. Beside them `tokens`, signed
 * off and not gated, and `sketch`, gated by its own `gate: true` and not filed.
 */
const gatedRun = (id: string) => {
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
      brief: 'Parse the --flag option',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      gates: ['plan'],
      stepsFiles: keepSteps(root, [
        { name: 'plan', after: [], body: 'Plan it.' },
        { name: 'implement', after: ['plan'], body: 'Implement it.' },
        { name: 'review', after: ['implement'], body: 'Review it.' },
        { name: 'tokens', after: [], body: 'Pick the tokens.' },
        { name: 'sketch', after: [], body: 'Sketch it.', gate: true },
      ]),
      steps: {
        plan: { taskId: `${id}-plan`, branch: `wf/${id}/plan` },
        implement: { taskId: null },
        review: { taskId: null },
        tokens: { taskId: `${id}-tokens` },
        sketch: { taskId: null },
      },
    }),
  );
  signedOff(`${id}-plan`, PLAN);
  signedOff(`${id}-tokens`, { outcome: 'done', summary: 'Picked them.', needs: null, artifacts: [] });
  return runText(root, id) ?? '';
};

const R = 'r-gate';
/** The run R's record as each test's seed writes it. */
let record = '';
/** The same run, called off while its plan waited at its gate. */
const CANCELLED = 'r-gate-cancelled';
/** The commands the decision offers at the plan gate, and what it says of the approve one. */
const approveCommand = `nemia approve ${R} plan`;
const sendBackCommand = `nemia retry ${R} plan --message '<objection>'`;
const approveSaid = `plan waits at its gate — with words: nemia approve ${R} plan --message "<words>"`;
beforeEachTest(() => {
  record = gatedRun(R);
  gatedRun(CANCELLED);
  plantMarker(root, CANCELLED, 'cancelled', at(20));
});

/** What the board sends, through vite's proxy: JSON, same-origin, and Host rewritten to the api's. */
const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

const approveOver = (step: string, body: unknown, headers: Record<string, string> = BOARD, run = R) =>
  app().request(`/api/namespaces/default/runs/${run}/steps/${step}/approve`, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const ask = (step: string, body: unknown, run = R) =>
  app().request(`/api/namespaces/default/runs/${run}/steps/${step}/retry`, { method: 'POST', headers: BOARD, body: JSON.stringify(body) });

/** Every file under a run's asks directory, waiting or consumed. */
const asked = (run = R) => {
  return askNames(root, run).sort();
};

/** Nothing was written: no ask nor approval, and the run's record as it was. */
const nothingWritten = (why: string, run = R) => {
  assert.deepEqual(asked(run), [], `no file beside the run: ${why}`);
  assert.equal(runText(root, run) ?? '', record.replaceAll(R, run), `the run's record untouched: ${why}`);
};

/** The class of what the package's `approveRun` refuses, which is what `nemia approve` prints. */
const approveRefuses = async (step: string, message?: string, run = R) => {
  try {
    await runWith(engine(), approveRun(run, step, message));
  } catch (err) {
    return (err as { _tag: string })._tag;
  }
  return assert.fail(`approve() approved ${step} of ${run}, and should have refused`);
};

/** What POST …/approve answers when it takes an approval (202). */
type Approved = { step: string; try: number; at: string; message: string | null; file: string };
/** The run object of `id` (`GET /api/runs/:id`). */
const object = async (id = R) => objectOf(app(), id);
const commandsOf = async (id = R) => ((await (await app().request(`/api/runs/${id}/decision`)).json()) as Decidable).commands;
/** The status of `id` as the RunList (`GET /api/runs`) judges it. */
const summary = async (id = R) => (await listedOf(app(), id)).status;

/** A step declaring `open` as questions in its schema, as the loader reads it and the run freezes it. */
const asking = (name: string, after: string[]) => ({
  ...parseWorkflow(name, '---\nkind: step\nplace: git\noutput: spec.schema.json\n---\nDesign it.\n', () =>
    JSON.stringify({
      type: 'object',
      properties: { open: { 'x-shape': 'questions', description: 'What is undecided.' } },
      required: ['open'],
      additionalProperties: false,
    }),
  ),
  after,
});

const cut: Question = {
  title: 'How is the card cut?',
  body: 'It is big.',
  options: [
    { label: 'a', meaning: 'The shape and the board first.' },
    { label: 'b', meaning: 'All of it at once.' },
  ],
  recommended: 'a',
  multiple: false,
};
const where: Question = {
  title: 'Where do the answers go?',
  body: 'Either or both.',
  options: [
    { label: 'retry', meaning: 'Into the next try.' },
    { label: 'gate', meaning: 'With the approval.' },
  ],
  recommended: null,
  multiple: true,
};

/** A run of `design → implement`, started `--gate design`, whose design signed off asking `cut` and `where`: it waits at its gate. */
const askingRun = (id: string) => {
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
      brief: 'Ask at the gate',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      gates: ['design'],
      stepsFiles: keepSteps(root, [asking('design', []), { name: 'implement', after: ['design'], body: 'Implement it.' }]),
      steps: { design: { taskId: `${id}-design`, branch: `wf/${id}/design` }, implement: { taskId: null } },
    }),
  );
  signedOff(`${id}-design`, { ...PLAN, open: [cut, where] });
};

/** A run of `design → implement`, started `--gate design`, whose design signed off with `asks`: it waits at its gate. */
const waitingRun = (id: string, asks: object[]) => {
  const design = parseWorkflow('design', '---\nkind: step\nplace: git\noutput: spec.schema.json\n---\nDesign it.\n', () =>
    JSON.stringify({ type: 'object', properties: { asks: { 'x-shape': 'asks' } }, required: ['asks'], additionalProperties: false }),
  );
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
      brief: 'Ask around the gate',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      gates: ['design'],
      stepsFiles: keepSteps(root, [
        { ...design, after: [] },
        { name: 'implement', after: ['design'], body: 'Implement it.' },
      ]),
      steps: { design: { taskId: `${id}-design`, branch: `wf/${id}/design` }, implement: { taskId: null } },
    }),
  );
  signedOff(`${id}-design`, { ...PLAN, asks });
};

/** The Status a request answered when its answers were refused (`Invalid`, a 422), and that it wrote nothing beside the run. */
const refused422 = async (res: Response, id: string) => {
  assert.equal(res.status, 422, await res.clone().text());
  assert.deepEqual(asked(id), [], 'nothing written');
  const body = (await res.json()) as Status;
  assert.equal(body.reason, 'Invalid');
  return body;
};

/** The reason each status of a refusal answers with. */
const REASON = { 400: 'BadRequest', 404: 'NotFound', 409: 'Conflict', 422: 'Invalid' } as const;

/** The Status a refused request answered with, at its status `status` and that status's reason. */
const refusedWith = async (res: Response, status: keyof typeof REASON, said: string) => {
  assert.equal(res.status, status, said);
  const body = (await res.json()) as Status;
  assert.equal(body.reason, REASON[status], said);
  return body;
};

describe('POST …/approve: what it refuses — a body, a run or step not there, empty words, a step the package will not approve, answers that do not fit — and nothing written', () => {
  test('a body `RunApprove` does not read is a 400, naming the key it refused', async () => {
    const bodies: Array<[unknown, string]> = [
      ['not json', 'payload'],
      [['Ship it.'], 'payload'],
      [null, 'payload'],
      [{ message: 42 }, 'payload.message'],
      [{ message: null }, 'payload.message'],
    ];
    for (const [body, field] of bodies) {
      const res = await approveOver('plan', body);
      assert.equal(res.status, 400, JSON.stringify(body));
      const said = (await res.json()) as {
        details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean };
      };
      assert.ok(said.details?.causes?.[0]?.field?.startsWith(field), `${JSON.stringify(body)} names ${field}: ${JSON.stringify(said)}`);
    }
    nothingWritten('a body that is not an approval');
  });
  test('a run or a step that does not exist is a 404, naming it', async () => {
    const noRun = await refusedWith(await approveOver('plan', {}, BOARD, 'r-nope'), 404, 'no run');
    assert.deepEqual(noRun.details, { kind: 'Run', name: 'r-nope' });
    const noStep = await refusedWith(await approveOver('deploy', {}), 404, 'no step');
    assert.deepEqual(noStep.details, { kind: 'Run', name: R, causes: [{ reason: 'FieldValueNotFound', field: 'params.step' }] });
    nothingWritten('a run or a step not there');
  });
  test('empty words are a 422, naming --message', async () => {
    for (const message of ['', '  \n ']) {
      await refusedWith(await approveOver('plan', { message }), 422, JSON.stringify(message));
    }
    nothingWritten('empty words');
  });
  test("REFUSED at shipped defaults: a step not gated, a gated step not signed off yet, and a step of a run called off are 409s in `approvalRefusal`'s words", async () => {
    const cases: Array<[string, string]> = [
      [R, 'tokens'],
      [R, 'implement'],
      [R, 'sketch'],
      [CANCELLED, 'plan'],
    ];
    for (const [run, step] of cases) {
      const error = await refusedWith(await approveOver(step, { message: 'Ship it.' }, BOARD, run), 409, `${run} ${step}`);
      assert.equal(error.reason, await approveRefuses(step, 'Ship it.', run));
    }
    nothingWritten('a step the package will not approve');
    nothingWritten('a step of a run called off', CANCELLED);
  });
  test("REFUSED at shipped defaults: an approval's answers that do not fit the questions the gated step asks now, and answers to a step that asks none, are 422s in `answerRefusal`'s words, answers that are no list a 400, and an approval that answers none of them names them — and no approval is written", async () => {
    const id = 'r-gate-asks-refused';
    askingRun(id);
    const misfit = [
      { question: cut.title, chose: ['c'] },
      { question: where.title, chose: ['gate'] },
    ];
    await refused422(await approveOver('design', { answers: misfit }, BOARD, id), id);
    await refused422(await approveOver('design', { answers: [{ question: cut.title, chose: ['a'] }] }, BOARD, id), id);
    assert.ok(askText(root, id, approvalAsk('design', 1)) === undefined, 'no approval file');
    const noList = await approveOver('design', { answers: 'a' }, BOARD, id);
    assert.equal(noList.status, 400, 'answers that are no list `RunApprove` reads');
    assert.ok(
      (
        (await noList.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }
      ).details?.causes?.[0]?.field?.startsWith('payload.answers'),
    );
    assert.deepEqual(asked(id), [], 'nothing written');

    for (const bare of [{}, { message: 'Approved as written.' }]) {
      const { message, details } = await refused422(await approveOver('design', bare, BOARD, id), id);
      assert.deepEqual(details?.causes, [{ reason: 'FieldValueRequired', field: 'payload.answers' }]);
      for (const { title } of [cut, where]) assert.ok(message.includes(title), `it names ${title}: ${message}`);
      const [remedy] = details?.remedies ?? [];
      assert.ok(remedy !== undefined && 'acts' in remedy);
      assert.deepEqual([...remedy.acts.map((act) => act.command), remedy.again?.command], ['decide', 'approve']);
    }
    await refusedWith(await approveOver('implement', {}, BOARD, id), 409, 'a step not at its gate keeps its own refusal');

    const none = 'r-gate-asks-none';
    gatedRun(none);
    for (const answers of [[], [{ question: cut.title, chose: ['a'] }]]) {
      await refused422(await approveOver('plan', { message: 'Go.', answers }, BOARD, none), none);
    }
    assert.ok(askText(root, none, approvalAsk('plan', 1)) === undefined, 'no approval file');
  });
});

describe('POST …/approve with `decided`: whose decision it was, as who approves says', () => {
  const shown = async (id: string) => (await object(id)).status.steps.find(({ name }) => name === 'plan')?.gate?.approval;
  test("one that says it is answered with it and served on the step's gate; one that does not has none", async () => {
    gatedRun('r-gate-decided');
    const relayed = { how: 'relayed', of: 'ann' } as const;
    const said = await approveOver('plan', { decided: relayed }, BOARD, 'r-gate-decided');
    assert.equal(said.status, 202, await said.clone().text());
    assert.deepEqual(((await said.json()) as RunApproved).decided, relayed);
    assert.deepEqual((await shown('r-gate-decided'))?.decided, relayed);
    gatedRun('r-gate-unsaid');
    const unsaid = await approveOver('plan', { message: 'Go.' }, BOARD, 'r-gate-unsaid');
    assert.ok(!('decided' in ((await unsaid.json()) as RunApproved)));
    const approval = await shown('r-gate-unsaid');
    assert.ok(approval && !('decided' in approval), 'nothing fills it in');
  });
  test('REFUSED: a decision of their own that names a user besides, and nothing is written', async () => {
    const own = gatedRun('r-gate-both');
    const res = await approveOver('plan', { decided: { how: 'own', of: 'ann' } }, BOARD, 'r-gate-both');
    assert.equal(res.status, 400);
    const cause = ((await res.json()) as Status).details?.causes?.[0];
    assert.deepEqual([cause?.reason, cause?.field], ['FieldValueInvalid', 'payload.decided.of']);
    assert.deepEqual([asked('r-gate-both'), runText(root, 'r-gate-both')], [[], own]);
  });
  test('REFUSED: a user who relays their own word, and nothing is written', async () => {
    gatedRun('r-gate-own-word');
    const res = await approveOver('plan', { decided: { how: 'relayed', of: 'owner' } }, BOARD, 'r-gate-own-word');
    const cause = (await refused422(res, 'r-gate-own-word')).details?.causes?.[0];
    assert.deepEqual([cause?.reason, cause?.field], ['FieldValueInvalid', 'payload.decided']);
  });
});

describe('POST …/approve with `budgets`: the caps a person gives the later steps written into the approval and shown at the gate; REFUSED: budgets that do not read, or name no later step, and nothing written', () => {
  test('a body whose `budgets` do not read is a 400 naming the key', async () => {
    for (const budgets of ['x', [{ step: 'review' }], [{ step: 'review', usd: '4' }]]) {
      const refusal = await refusedWith(await approveOver('plan', { budgets }), 400, JSON.stringify(budgets));
      assert.ok(refusal.details?.causes?.[0]?.field?.startsWith('payload.budgets'), JSON.stringify(refusal));
    }
    nothingWritten('budgets that do not read');
  });
  test("a budget for a step that does not come after the gate is the command's refusal", async () => {
    const res = await approveOver('plan', { budgets: [{ step: 'tokens', usd: 4 }] });
    assert.ok(res.status >= 400 && res.status < 500, `refused, answered ${String(res.status)}`);
    nothingWritten('a budget for tokens, which does not come after plan');
  });
  test('the caps given are written into the approval, and the gate shows them approved', async () => {
    const id = 'r-gate-budgets';
    gatedRun(id);
    const res = await approveOver('plan', { budgets: [{ step: 'review', usd: 4 }] }, BOARD, id);
    assert.equal(res.status, 202, await res.clone().text());
    const written = JSON.parse(askText(root, id, approvalAsk('plan', 1)) ?? '') as { budgets?: unknown };
    assert.deepEqual(written.budgets, { review: 4 });
    const plan = (await object(id)).status.steps.find((s) => s.name === 'plan');
    assert.equal(plan?.gate?.budgets?.from, 'approved');
    assert.deepEqual(
      plan?.gate?.budgets?.steps.map((b) => [b.step, b.usd]),
      [['review', 4]],
    );
  });
});

describe('a person approves a gate on the board: the need on the list and the detail, the approval written as `nemia approve` writes it, then the step waits on nobody', () => {
  let took!: Approved | undefined;
  const s = story(test);
  s.test(
    "a run's detail carries its gates and each gated step's gate — awaiting approval, or not signed off yet — and the list and the detail carry the need `approve plan`, in `nemia get runs`'s words",
    async () => {
      const run = await object();
      assert.deepEqual(
        run.status.gates,
        [{ step: 'plan' }, { step: 'sketch' }],
        "the start's gate and the step's own, in the order they run, each held after its step",
      );
      assert.deepEqual(
        run.status.steps.map(({ name, message, approve, gate }) => ({ name, message, approve, gate })),
        [
          { name: 'plan', message: 'awaiting approval', approve: 'approve plan', gate: { awaiting: true, approval: null } },
          { name: 'implement', message: 'pending', approve: null, gate: null },
          { name: 'review', message: 'pending', approve: null, gate: null },
          { name: 'tokens', message: 'unverified · done', approve: null, gate: null },
          { name: 'sketch', message: 'pending', approve: null, gate: { awaiting: false, approval: null } },
        ],
        'sketch is gated and not signed off: nothing to approve yet',
      );
      const planCloseout = (await closeoutOf(app(), R, 'plan'))?.closeout;
      assert.deepEqual(
        [planCloseout?.summary, planCloseout?.body],
        [PLAN.summary.split('\n')[0], PLAN.summary],
        "the closeout a person approves is the step's own: its first line the summary, the whole the body",
      );
      assert.deepEqual(run.status.waitingOnYou, ['plan']);
      assert.deepEqual(run.status.waitingOnYouWords, ['approve plan']);

      const words = await runWith(engine(), list(engine(), runsNow(root).runs.read(R)));
      assert.deepEqual(run.status.waitingOnYouWords, onYouWords(words), 'as `nemia get runs` has it after `→ waiting on you:`');
      const listed = await summary();
      assert.deepEqual(listed.waitingOnYou, words.waitingOnYou);
      assert.deepEqual(listed.waitingOnYouWords, ['approve plan']);
      assert.deepEqual(
        listed.steps.map((s) => [s.name, s.approve]),
        [
          ['plan', 'approve plan'],
          ['implement', null],
          ['review', null],
          ['tokens', null],
          ['sketch', null],
        ],
      );
      assert.deepEqual(
        listed.steps.map((s) => s.gate),
        run.status.steps.map((s) => s.gate),
        "the RunList carries each step's gate as the run object does",
      );

      assert.equal(run.status.steps.find((s) => s.name === 'plan')?.blocker, undefined, 'a gate is approved: nothing stops the step');
      assert.deepEqual(
        (await commandsOf()).map(({ label, command, said, step }) => ({ label, command, said, step })),
        [
          { label: 'approve', command: approveCommand, said: approveSaid, step: 'plan' },
          { label: 'send back', command: sendBackCommand, said: null, step: 'plan' },
        ],
        "the decision offers the gate's two commands alone",
      );

      const cancelled = await summary(CANCELLED);
      assert.deepEqual(
        [cancelled.waitingOnYou, cancelled.waitingOnYouWords, cancelled.steps[0].approve],
        [[], [], null],
        'a run called off waits on nobody: no need, though its step still reads as it stands',
      );
    },
  );
  s.test(
    "an approval as the board sends it is the package's: 202 with the step, the try, when, the words and its file — the file as `nemia approve` writes it, the record untouched",
    async () => {
      const res = await approveOver('plan', { message: 'Ship the second reading.' });
      assert.equal(res.status, 202, await res.clone().text());
      took = (await res.json()) as Approved;
      assert.deepEqual(
        { ...took, at: undefined },
        {
          step: 'plan',
          try: 1,
          at: undefined,
          message: 'Ship the second reading.',
          file: askWhere(root, R, { of: 'gate', step: 'plan', n: 1 }),
          actor: SEATED,
          loop: false,
          next: 'waiting',
          caps: [],
        },
      );
      assert.ok(!Number.isNaN(Date.parse(took.at)), took.at);
      assert.deepEqual(JSON.parse(askText(root, R, approvalAsk('plan', 1)) ?? ''), {
        step: 'plan',
        try: 1,
        at: took.at,
        message: 'Ship the second reading.',
        actor: SEATED,
      });
      assert.deepEqual(asked(), ['approve-plan-1']);
      assert.equal(runText(root, R) ?? '', record, "the api wrote nothing of the run's record");
      assert.equal(standIn().stopped.length, 0, 'and stopped nothing');
    },
  );
  s.test(
    'the detail reads the approval under the step, with who gave it (the person, on the token the request presented), which waits on nobody, as `nemia get runs` has it',
    async () => {
      assert.ok(took);
      const run = await object();
      const plan = stepOf(run, 'plan');
      assert.deepEqual(plan.gate, {
        awaiting: false,
        approval: { try: 1, at: took.at, message: 'Ship the second reading.', actor: SEATED },
      });
      assert.equal(plan.approve, null);
      assert.deepEqual([run.status.waitingOnYou, run.status.waitingOnYouWords], [[], []]);
      const words = await runWith(engine(), list(engine(), runsNow(root).runs.read(R)));
      assert.equal(
        plan.message,
        words.steps.find((s) => s.name === 'plan')?.message,
        'as `nemia get runs` has it until the tick files what waits',
      );
      assert.deepEqual((await summary()).waitingOnYou, words.waitingOnYou, 'and nobody waited on, as `nemia get runs` has it');
    },
  );
  s.test('a second approval is refused (409), naming the try approved and when, and nothing more is written', async () => {
    assert.ok(took);
    const error = await refusedWith(await approveOver('plan', { message: 'Ship the first reading.' }), 409, 'approved once');
    assert.equal(error.reason, await approveRefuses('plan', 'Ship the first reading.'));
    assert.deepEqual(asked(), ['approve-plan-1']);
  });
  s.test('an approval with no words is written with none, and the detail reads its words as null', async () => {
    const id = 'r-gate-wordless';
    gatedRun(id);
    const res = await approveOver('plan', {}, BOARD, id);
    assert.equal(res.status, 202, await res.clone().text());
    const wordless = (await res.json()) as Approved;
    assert.equal(wordless.message, null);
    const { at: when, ...written } = JSON.parse(askText(root, id, approvalAsk('plan', 1)) ?? '');
    assert.deepEqual([written, when], [{ step: 'plan', try: 1, actor: SEATED }, wordless.at]);
    assert.deepEqual((await object(id)).status.steps[0].gate, {
      awaiting: false,
      approval: { try: 1, at: wordless.at, message: null, actor: SEATED },
    });
  });
  s.test(
    "an approval's answers that fit are its words, in the package's words for the steps after the gate, the words beside them their note, ending with who answered; and the gate serves the answers and the note as data",
    async () => {
      const id = 'r-gate-asks';
      askingRun(id);
      const answers = [
        { question: where.title, chose: ['gate'], own: 'And the retry.' },
        { question: cut.title, chose: ['a'] },
      ];
      const res = await approveOver('design', { message: 'Go.', answers }, BOARD, id);
      assert.equal(res.status, 202, await res.clone().text());
      const answered = (await res.json()) as Approved;
      const words = approvedAnswerText('design', [cut, where], answers, 'Go.', actorWords(SEATED));
      assert.equal(answered.message, words);
      const written = JSON.parse(askText(root, id, approvalAsk('design', 1)) ?? '') as { message: string };
      assert.equal(written.message, words);
      const inOrder = [answers[1], answers[0]];
      assert.ok(words.startsWith("The person's answers to design's questions:"), words);
      assert.ok(words.endsWith('Note: Go.\n\nAnswered by: owner, on harness'), words);
      assert.deepEqual((await object(id)).status.steps[0].gate, {
        awaiting: false,
        approval: { try: 1, at: answered.at, message: words, answers: inOrder, note: 'Go.', actor: SEATED },
      });
    },
  );
});

describe('a person sends a step back from its gate: refused without words, asked with them — then its approval is refused — and answers carried as the try’s message', () => {
  const s = story(test);
  const id = 'r-gate-back';
  s.test(
    "REFUSED at shipped defaults: sending a step back from its gate without words is a 409 in `retryRefusal`'s words, and nothing is written",
    async () => {
      gatedRun(id);
      for (const how of [{ mode: 'continue' }, { mode: 'fresh' }] as const) {
        const error = await refusedWith(await ask('plan', how, id), 409, JSON.stringify(how));
        let refused = '';
        await runWith(engine(), retryRun(id, 'plan', how, { stopBlocked: true })).catch((err: { _tag: string }) => {
          refused = err._tag;
        });
        assert.equal(error.reason, refused);
      }
      assert.deepEqual(asked(id), [], 'nothing written on a send-back with no words');
    },
  );
  s.test(
    "with words it is the answer box's ask: 202, the step still at its gate until the tick files the try, and the run waits on nobody",
    async () => {
      const back = await ask('plan', { mode: 'continue', message: 'Store the flag before you parse it.' }, id);
      assert.equal(back.status, 202, await back.clone().text());
      assert.deepEqual(await back.json(), { try: 2, file: askWhere(root, id, { of: 'try', step: 'plan', n: 2 }), stopFirst: false });
      const plan = (await object(id)).status.steps[0];
      assert.deepEqual(plan.asked, {
        try: 2,
        mode: 'continue',
        model: null,
        message: 'Store the flag before you parse it.',
        stopFirst: false,
      });
      assert.deepEqual(
        [plan.message, plan.gate, plan.approve],
        ['awaiting approval', { awaiting: true, approval: null }, null],
        'still at its gate until the tick files the try',
      );
      assert.deepEqual((await object(id)).status.waitingOnYouWords, [], 'not waiting on you: what is asked of you, you asked');
      assert.deepEqual(
        await (await app().request(`/api/runs/${id}/decision`)).json(),
        { running: true },
        'the send-back is due, so the run moves and waits on nobody: nothing to decide, as `nemia decide` says, and so no gate offered',
      );
    },
  );
  s.test('its approval is refused while the send-back is asked for (409), and nothing more is written', async () => {
    const error = await refusedWith(await approveOver('plan', { message: 'Ship it.' }, BOARD, id), 409, 'asked for');
    assert.equal(error.reason, await approveRefuses('plan', 'Ship it.', id));
    assert.deepEqual(asked(id), ['retry-plan-2']);
  });
  s.test(
    "a send-back from a gate that asks carries the answers as its try's message, in `answerText`'s words, its objection their note; answers that do not fit are a 422 and nothing is written",
    async () => {
      const asks = 'r-gate-asks-back';
      askingRun(asks);
      await refused422(await ask('design', { mode: 'continue', answers: [{ question: cut.title, chose: ['a'] }] }, asks), asks);
      const answers = [
        { question: cut.title, chose: ['b'] },
        { question: where.title, chose: ['retry'] },
      ];
      const back = await ask('design', { mode: 'continue', message: 'Cut it smaller.', answers }, asks);
      assert.equal(back.status, 202, await back.clone().text());
      const written = JSON.parse(askText(root, asks, retryAsk('design', 2)) ?? '') as { message: string };
      assert.equal(written.message, answerText([cut, where], answers, 'Cut it smaller.', actorWords(SEATED)));
      assert.deepEqual(asked(asks), ['retry-design-2']);
      assert.ok(!('unanswered' in ((await back.json()) as object)), 'answered, so none is left');
    },
  );
  s.test('a send-back in words alone is taken, and names each question it leaves without an answer', async () => {
    const words = 'r-gate-asks-words';
    askingRun(words);
    const back = await ask('design', { mode: 'continue', message: 'Cut it smaller.' }, words);
    assert.equal(back.status, 202, await back.clone().text());
    assert.deepEqual(((await back.json()) as RunAsked).unanswered, [cut.title, where.title]);
  });
});

test('an approval with open waits answers the hold it put, its runs and its cards, and the run object the same', async () => {
  gatedRun('r-awaited');
  plantCard(root, 'awaited-c1', '---\nworkflow: dev\n---\nDo it.\n');
  const wait = (name: string, kind: string, on: string) => ({ kind: 'wait', name, on: { kind, name: on }, why: 'it comes first' });
  waitingRun('r-waiting', [wait('run', 'Run', 'r-awaited'), wait('card', 'Card', 'awaited-c1')]);
  const res = await approveOver('design', {}, BOARD, 'r-waiting');
  assert.equal(res.status, 202, await res.clone().text());
  const { hold, next } = (await res.json()) as RunApproved;
  assert.deepEqual([hold?.runs, hold?.cards, next], [['r-awaited'], ['awaited-c1'], 'waiting']);
  const { holding } = (await object('r-waiting')).status;
  assert.deepEqual([holding?.runs.map((r) => r.run), holding?.cards], [['r-awaited'], ['awaited-c1']]);
});
