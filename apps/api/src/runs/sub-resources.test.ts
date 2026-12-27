/**
 * The step read on its route (`GET /api/runs/:runId/steps/:step`): by `include`, a step's tries, or the one try `try` names with its
 * closeout,
 * what it was told and the path of its task, each part the package's read; a part it does not have is a 400, and a step or a try the run
 * does not have a 404.
 *
 * On the stand-ins: the runtime's test engine, its task filed and settled by hand, and the test place, under the record this file seeds.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { parseWorkflow } from 'agent-orchestrator/workflow';
import { SHORT_FIELD, type StepCloseout } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));

/** The step, whose output declares one field. */
const IMPLEMENT = parseWorkflow(
  'implement',
  '---\nkind: step\nplace: git\nharness: claude\nchecks:\n  - name: unit\n    run: npm test\n  - name: lint\n    run: npm run lint\noutput: built.schema.json\n---\nImplement it.\n',
  () => JSON.stringify({ type: 'object', properties: { outline: { type: 'string' } }, required: ['outline'], additionalProperties: false }),
);

const R = 'r-sub';
fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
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
    brief: 'Sub-resources',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-11-02T06:00:00.000Z',
    stepsFiles: keepSteps(root, [{ ...IMPLEMENT, after: [] }]),
    steps: { implement: { taskId: 't-sub', check: { taskId: 't-sub-unit', tasks: { unit: 't-sub-unit', lint: 't-sub-lint' } } } },
  }),
);
/** A question any step may ask, by its title. */
const question = (title: string) => ({
  title,
  body: 'Either.',
  options: [
    { label: 'one', meaning: 'One way.' },
    { label: 'two', meaning: 'Another.' },
  ],
  recommended: null,
  multiple: false,
});
/** A step that asks its questions under `open` and what only a person can do under `around`, beside a `goal` and a `later`. */
const asking = (name: string) => ({
  ...parseWorkflow(name, '---\nkind: step\nplace: git\nharness: claude\noutput: spec.schema.json\n---\nDesign it.\n', () =>
    JSON.stringify({
      type: 'object',
      properties: {
        goal: { type: 'string' },
        open: { 'x-shape': 'questions', description: 'What is undecided.' },
        around: { 'x-shape': 'asks', description: 'What is asked around the gate.' },
        later: { type: 'string' },
      },
      required: ['goal', 'open', 'around', 'later'],
      additionalProperties: false,
    }),
  ),
  after: [],
});
const ASKS = 'r-sub-asks';
plantRun(
  root,
  ASKS,
  JSON.stringify({
    id: ASKS,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Ask under a name of its own',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-11-02T06:00:00.000Z',
    stepsFiles: keepSteps(root, [asking('design'), asking('broken'), asking('unsigned'), asking('followed')]),
    steps: {
      design: { taskId: 't-asks-2', tries: [{ taskId: 't-asks-1', cause: 'retries' }] },
      broken: { taskId: 't-asks-broken' },
      unsigned: { taskId: null },
      followed: { taskId: 't-asks-followed', declared: ['goal', 'open', 'around'] },
    },
  }),
);

/** An output field too long for a read that names no field. */
const LONG = 'y'.repeat(SHORT_FIELD + 1);

beforeEachTest(() => {
  Effect.runSync(engine().file({ id: 't-sub', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle('t-sub', 'succeeded', {
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Built it.', needs: null, artifacts: ['NOTES.md'], outline: LONG },
  });
  const around = [{ kind: 'do', name: 'sign-in', what: 'Sign in to the registry.', why: 'It asks a person.' }];
  for (const [id, asked] of [
    ['t-asks-1', { open: [question('How?')], around: [] }],
    ['t-asks-2', { open: [question('How?'), question('Where?')], around }],
    ['t-asks-followed', { open: [], around: [] }],
    ['t-asks-broken', { open: [{ title: 'How?' }], around: [] }],
  ] as const) {
    Effect.runSync(engine().file({ id, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
    standIn().settle(id, 'succeeded', {
      exitCode: 0,
      closeout: { outcome: 'done', summary: 'Designed it.', needs: null, artifacts: [], goal: 'Ask.', ...asked },
    });
  }
  for (const id of ['t-sub-unit', 't-sub-lint']) {
    Effect.runSync(engine().file({ id, brief: 'npm test', cwd: '/code/app', harness: 'command' }));
    standIn().settle(id, 'succeeded', { exitCode: 0 });
  }
});

const get = async (url: string) => {
  const res = await app().request(url);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
/** The tries a read of the step answered, whole or narrowed by its keys. */
const triesIn = (body: Record<string, unknown>) =>
  ((body.kind === 'PartialAnswer' ? body.answer : body) as { tries: { closeout?: Partial<StepCloseout> }[] }).tries;
const at = `/api/runs/${R}/steps/implement`;

describe("a run's step answers its tries, one try with its closeout and what it was told, by the parts asked", () => {
  test('the tries: the one try the step ran, where no part is named', async () => {
    const { status, body } = await get(at);
    assert.equal(status, 200);
    assert.deepEqual(Object.keys(body), ['tries'], 'the tries alone');
    assert.deepEqual(
      (body as { tries: Array<{ try: number }> }).tries.map((x) => x.try),
      [1],
      'one try',
    );
  });
  test("'try' narrows the tries part to that try, whose closeout is the one the tries part carries", async () => {
    const all = await get(at);
    const one = await get(`${at}?try=1`);
    assert.equal(one.status, 200);
    const [only] = (one.body as { tries: Array<{ closeout: { summary: string } }> }).tries;
    assert.deepEqual(only, (all.body as { tries: unknown[] }).tries[0], 'the same try, read once');
    assert.equal(only?.closeout.summary, 'Built it.', 'the step signed off with it');
  });
  test('the told and the path layers answer beside the tries, each only where asked', async () => {
    const told = await get(`${at}?include=told`);
    assert.equal(told.status, 200);
    assert.deepEqual(Object.keys(told.body), ['told']);
    const both = await get(`${at}?include=tries,told`);
    assert.equal(both.status, 200, JSON.stringify(both.body));
    assert.deepEqual(Object.keys(both.body).sort(), ['told', 'tries']);
    assert.deepEqual((both.body as { told: unknown }).told, told.body.told, 'a part is the same read alone or beside the others');
  });
  test('the files a closeout handed on are counted, and listed only where `include` names them or a key is theirs', async () => {
    const closeoutAt = async (query: string) => {
      const { body } = await get(`${at}${query}`);
      return triesIn(body)[0]?.closeout;
    };
    const plain = await closeoutAt('');
    assert.deepEqual([plain?.artifacts, plain?.artifactsLeftOut], [[], 1]);
    for (const query of ['?include=artifacts', '?include=tries,artifacts', '?keys=tries.closeout.artifacts']) {
      const asked = await closeoutAt(query);
      assert.deepEqual([asked?.artifacts?.length, asked?.artifactsLeftOut], [1, undefined], query);
    }
  });
  test('`keys` answers the checks of one try alone, each under its name, and a long output field whole though `fields` is sent empty', async () => {
    const { status, body } = await get(`${at}?try=1&keys=tries.checks.verdict.result`);
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual(body, {
      kind: 'PartialAnswer',
      apiVersion: 'nemia/v1',
      keys: ['tries.checks.verdict.result'],
      answer: {
        tries: [
          {
            try: 1,
            asked: { questions: 0, toDo: 0 },
            checks: [
              { name: 'unit', verdict: { result: 'passed' } },
              { name: 'lint', verdict: { result: 'passed' } },
            ],
          },
        ],
      },
    });
    const output = await get(`${at}?fields=&keys=tries.closeout.output`);
    assert.equal(triesIn(output.body)[0]?.closeout?.output?.outline, LONG);
    assert.deepEqual(Object.keys(triesIn(output.body)[0]?.closeout ?? {}).sort(), ['missing', 'output', 'outputLeftOut']);
  });
  test('the narrowest read of a step that asks under a field of its own name says how much each try asked, and which fields it left out', async () => {
    const { status, body } = await get(`/api/runs/${ASKS}/steps/design?keys=tries.closeout.output&fields=goal`);
    assert.equal(status, 200, JSON.stringify(body));
    const left = { output: { goal: 'Ask.' }, outputLeftOut: ['open', 'around'], missing: ['later'] };
    assert.deepEqual(body.answer, {
      tries: [
        { try: 1, asked: { questions: 1, toDo: 0 }, closeout: left },
        { try: 2, asked: { questions: 2, toDo: 1 }, closeout: left },
      ],
    });
  });
  test('a try that has not signed off, and one whose questions do not read, say that what they asked is not known, never none', async () => {
    for (const step of ['unsigned', 'broken']) {
      const { body } = await get(`/api/runs/${ASKS}/steps/${step}`);
      assert.deepEqual(
        (body as { tries: { asked: unknown }[] }).tries.map((one) => one.asked),
        [null],
        step,
      );
    }
  });
  test('a field its step declares and the closeout left out is answered as left out, by its name in `fields` or in `keys`; every field and none are names too', async () => {
    const step = `/api/runs/${ASKS}/steps/design`;
    for (const query of ['?fields=goal,later', '?fields=later', '?keys=tries.closeout.output.later', '?fields=*', '?fields=']) {
      const { status, body } = await get(`${step}${query}`);
      assert.equal(status, 200, `${query}: ${JSON.stringify(body)}`);
      assert.deepEqual(triesIn(body)[1]?.closeout?.missing, ['later'], query);
    }
    assert.equal((await get(`/api/runs/${ASKS}/steps/unsigned?fields=goal`)).status, 200, 'no closeout to judge a name by');
  });
  test('REFUSED: a field no closeout knows, and a key under one it has not, are 422s naming those it holds', async () => {
    const step = `/api/runs/${ASKS}/steps/design`;
    for (const [query, field] of [
      ['?fields=questions,nonexistent_field', 'query.fields'],
      ['?keys=tries.closeout.output&fields=questions', 'query.fields'],
      ['?keys=tries.closeout.output.nonexistent', 'query.keys'],
    ] as const) {
      const { status, body } = await get(`${step}${query}`);
      assert.equal(status, 422, `${query}: ${JSON.stringify(body)}`);
      const { message, details } = body as { message: string; details: { causes: unknown } };
      assert.deepEqual(details.causes, [{ reason: 'FieldValueNotSupported', field }]);
      for (const held of ['goal', 'open', 'around']) assert.ok(message.includes(held), `${query} names ${held}: ${message}`);
    }
  });
  test('REFUSED: a field the step declares only since its try was filed is one the closeout neither gave nor missed, by `fields` as by `keys`', async () => {
    const step = `/api/runs/${ASKS}/steps/followed`;
    for (const query of ['?try=1&fields=later', '?fields=later', '?keys=tries.closeout.output.later']) {
      const { status, body } = await get(`${step}${query}`);
      assert.equal(status, 422, `${query}: ${JSON.stringify(body)}`);
    }
    assert.equal((await get(`${step}?fields=goal`)).status, 200);
  });
  test('REFUSED: `fields` on a read that asks no tries, which has no closeout to narrow; one naming none is taken', async () => {
    const step = `/api/runs/${ASKS}/steps/design`;
    for (const query of ['?include=told', '?keys=told']) {
      const { status, body } = await get(`${step}${query}&fields=goal`);
      assert.equal(status, 422, `${query}: ${JSON.stringify(body)}`);
      assert.deepEqual((body as { details: { causes: unknown } }).details.causes, [{ reason: 'FieldValueInvalid', field: 'query.fields' }]);
      assert.equal((await get(`${step}${query}&fields=`)).status, 200, query);
    }
  });
  test('REFUSED: a part the read does not have is a 400 naming the first of them', async () => {
    const { status, body } = await get(`${at}?include=tries,nonesuch`);
    assert.equal(status, 400);
    assert.equal((body as { reason: string }).reason, 'BadRequest', JSON.stringify(body));
  });
  test('REFUSED: a try or a step the run does not have is a 404', async () => {
    assert.equal((await get(`${at}?try=7`)).status, 404, 'no try 7');
    assert.equal((await get(`/api/runs/${R}/steps/gone`)).status, 404, 'no step gone');
  });
});
