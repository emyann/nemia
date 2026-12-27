/**
 * The questions a closeout asks, on a run's detail (`StepCloseout.questions`), and a person's answers to them on POST …/retry
 * (`givenAnswers`, the package's): checked against the questions the step's current closeout asks, written as the words the package
 * gives them (`answerText`), and refused (422) when they do not fit or ride on a recheck, and (400) when they are no list `RunRetry`
 * reads. A closeout that asks in free text is answered as before; one whose question fields do not read says why (`refused`), and the
 * run asks its session to mend them before a person's word.
 *
 * One table of what the route refuses, then the story of a person reading the questions and answering them.
 *
 * On the stand-ins: the runtime's test engine, each step's task filed and settled with its closeout by hand, and the test place, under
 * the run record this file seeds. The table runs first: the story writes asks beside the run, and they stay.
 */
import { root, SEATED } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { approvalAsk, askNames, askText, keepSteps, plantAsk, plantRun, retryAsk, testPlace } from 'agent-orchestrator/testing';
import { appOver, beforeEachTest, eachTest, engineFor } from '../../test/placed.ts';
import { story } from 'test-kit/checkpoints';
import { closeoutOf, objectOf, stepOf } from '../../test/run-reads.ts';

import { answerText, type Question } from 'agent-orchestrator/run';
import { parseWorkflow } from 'agent-orchestrator/workflow';
import { actorWords, type RunAsked, type Status } from 'objects';

const T0 = Date.parse('2026-09-30T06:00:00.000Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const standIn = eachTest(testEngine);
const stand = eachTest(testPlace);
const app = eachTest(() => appOver(standIn(), stand()));

/** A step's task that ran once on Codex and signed off with `closeout`. */
const signedOff = (taskId: string, closeout: object) => {
  Effect.runSync(engineFor(standIn()).file({ id: taskId, brief: 'Do it.', cwd: '/code/app', harness: 'codex' }));
  standIn().settle(taskId, 'succeeded', { exitCode: 0, closeout });
};

/** A step declaring `open` in its schema, and every field of `more`, as the loader reads it and the run freezes it. */
const declaring = (name: string, open: object, more: Record<string, object> = {}) =>
  parseWorkflow(name, '---\nkind: step\nplace: git\noutput: spec.schema.json\n---\nDesign it.\n', () =>
    JSON.stringify({
      type: 'object',
      properties: { open, ...more },
      required: ['open', ...Object.keys(more)],
      additionalProperties: false,
    }),
  );
const QUESTIONS = { 'x-shape': 'questions', description: 'What is undecided.' };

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

const R = 'r-answers';
const closeout = (outcome: string, open: unknown) => ({ outcome, summary: 'Half.', needs: 'Two questions.', artifacts: [], open });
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
    brief: 'Ask by choices',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: at(0),
    stepsFiles: keepSteps(root, [
      declaring('design', QUESTIONS),
      declaring('spec', QUESTIONS),
      declaring('broken', QUESTIONS),
      declaring('plain', { type: 'array', items: { type: 'string' } }),
      declaring('twice', QUESTIONS, { later: QUESTIONS }),
    ]),
    steps: {
      design: { taskId: 't-a-design' },
      spec: { taskId: 't-a-spec' },
      broken: { taskId: 't-a-broken' },
      plain: { taskId: 't-a-plain' },
      twice: { taskId: 't-a-twice' },
    },
  }),
);
beforeEachTest(() => {
  signedOff('t-a-design', closeout('blocked', [cut, where]));
  signedOff('t-a-spec', closeout('done', [cut]));
  signedOff('t-a-broken', closeout('blocked', [{ ...cut, recommended: 'z' }]));
  signedOff('t-a-plain', closeout('blocked', ['Postgres or MySQL?']));
  signedOff('t-a-twice', { ...closeout('blocked', [cut]), later: [{ ...where, title: cut.title }] });
});

const BOARD = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', host: '127.0.0.1:8787' };
const ask = (step: string, body: unknown) =>
  app().request(`/api/namespaces/default/runs/${R}/steps/${step}/retry`, { method: 'POST', headers: BOARD, body: JSON.stringify(body) });
const asked = () => askNames(root, R).sort();
const refused = async (res: Response, status: number) => {
  assert.equal(res.status, status, await res.clone().text());
  return (await res.json()) as Status;
};

describe('POST …/retry with answers: what it refuses — answers that do not fit the questions the step asks now, answers on a recheck (422s), answers that are no list (a 400) — and nothing written', () => {
  const rows: Array<[string, string, object]> = [
    [
      'an option the question does not offer',
      'design',
      {
        mode: 'continue',
        answers: [
          { question: cut.title, chose: ['c'] },
          { question: where.title, chose: ['gate'] },
        ],
      },
    ],
    ['a question left unanswered', 'design', { mode: 'continue', answers: [{ question: cut.title, chose: ['a'] }] }],
    [
      'a step that asks in free text asks no question answers can name',
      'plain',
      { mode: 'continue', answers: [{ question: 'Postgres or MySQL?', chose: [] }] },
    ],
    [
      'nor one whose fields ask one title twice',
      'twice',
      {
        mode: 'continue',
        answers: [
          { question: cut.title, chose: ['a'] },
          { question: cut.title, chose: ['retry'] },
        ],
      },
    ],
    ['answers on a recheck', 'design', { mode: 'recheck', answers: [{ question: cut.title, chose: ['a'] }] }],
  ];
  for (const [name, step, body] of rows)
    test(name, async () => {
      assert.equal((await refused(await ask(step, body), 422)).reason, 'Invalid');
      assert.deepEqual(asked(), []);
    });
  test('answers that are no list', async () => {
    const field = (await refused(await ask('design', { mode: 'continue', answers: 'a' }), 400)).details?.causes?.[0]?.field;
    assert.ok(field?.startsWith('payload.answers'), field);
    assert.deepEqual(asked(), []);
  });
  test('an answer whose none is not true or false', async () => {
    const body = { mode: 'continue', answers: [{ question: cut.title, chose: [], none: 'yes' }] };
    const field = (await refused(await ask('design', body), 400)).details?.causes?.[0]?.field;
    assert.ok(field?.startsWith('payload.answers'), field);
    assert.deepEqual(asked(), []);
  });
});

describe('a person reads the questions a closeout asks on the run’s detail and answers them on the try: the answers are its message, in the package’s words', () => {
  const s = story(test);
  s.test(
    "a closeout's questions are on the run's detail, blocked or done; a field that asks in free text, or does not decode, has none",
    async () => {
      const run = await objectOf(app(), R);
      const questions = async (name: string) => (await closeoutOf(app(), R, name))!.closeout!.questions;
      assert.deepEqual(await questions('design'), [{ field: 'open', questions: [cut, where] }]);
      assert.deepEqual(await questions('spec'), [{ field: 'open', questions: [cut] }], 'a done step’s questions, drawn read-only');
      assert.deepEqual(await questions('plain'), []);
      assert.deepEqual(await questions('broken'), [], 'drawn as any other field');
      assert.deepEqual(
        await questions('twice'),
        [],
        'two fields asking one title: an answer names its question by title alone, so it is answered in words',
      );
      const refused = async (name: string) => (await closeoutOf(app(), R, name))!.closeout!.refused;
      assert.equal((await refused('design')).length, 0, 'questions that read are accepted');
      assert.match((await refused('broken'))[0] ?? '', /`open`[\s\S]*"z"/, 'why `open` was not read as questions');
      assert.match((await refused('twice'))[0] ?? '', /"How is the card cut\?"/, 'which title two questions share');
      assert.equal(stepOf(run, 'design').needs, 'Two questions.', '`needs` stays the one line it was');
    },
  );
  s.test(
    'answers that fit, none of the options among them, are the try’s message, in the package’s words, their note the message beside them; a free-text question still takes a message, and questions that do not read wait on the run',
    async () => {
      const answers = [
        { question: cut.title, chose: [], none: true, own: 'Three ways.' },
        { question: where.title, chose: ['retry', 'gate'] },
      ];
      const res = await ask('design', { mode: 'continue', message: 'Thanks.', answers });
      assert.equal(res.status, 202, await res.clone().text());
      const written = JSON.parse(askText(root, R, retryAsk('design', 2)) ?? '') as { mode: string; message: string };
      assert.equal(written.mode, 'continue');
      assert.equal(written.message, answerText([cut, where], answers, 'Thanks.', actorWords(SEATED)));
      assert.ok(written.message.endsWith('Answered by: owner, on harness'), written.message);

      assert.ok(!('unanswered' in ((await res.json()) as object)), 'answered, so none is left');
      const plain = await ask('plain', { mode: 'continue', message: 'Postgres.' });
      assert.equal(plain.status, 202, await plain.clone().text());
      assert.equal((JSON.parse(askText(root, R, retryAsk('plain', 2)) ?? '') as { message: string }).message, 'Postgres.');
      const twice = await ask('twice', { mode: 'continue', message: 'Shape first, into the retry.' });
      assert.equal(twice.status, 409, 'questions that do not read are refused back to the session first: the run asks it to mend them');
    },
  );
});

test('a retry names each question it leaves, but a recheck, and a retry of a step whose approval stands, name none', async () => {
  const left = 'r-answers-left';
  const checked = (name: string) => ({ ...declaring(name, QUESTIONS), check: 'npm test' });
  const tasks = (name: string) => ({ taskId: `t-l-${name}`, check: { taskId: `t-l-${name}-check` } });
  plantRun(
    root,
    left,
    JSON.stringify({
      id: left,
      repo: '/code/app',
      workspace: '/code/app',
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Ask, then fail a check',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: at(0),
      gates: ['approved'],
      stepsFiles: keepSteps(root, [checked('worded'), checked('rechecked'), checked('approved')]),
      steps: { worded: tasks('worded'), rechecked: tasks('rechecked'), approved: tasks('approved') },
    }),
  );
  for (const name of ['worded', 'rechecked', 'approved']) {
    signedOff(`t-l-${name}`, closeout('done', [cut]));
    Effect.runSync(engineFor(standIn()).file({ id: `t-l-${name}-check`, brief: 'Check it.', cwd: '/code/app', harness: 'command' }));
    standIn().settle(`t-l-${name}-check`, 'failed', { exitCode: 1 });
  }
  plantAsk(root, left, approvalAsk('approved', 1), JSON.stringify({ step: 'approved', try: 1, at: at(60), message: 'Cut it as a.' }));
  const post = (step: string, body: object) =>
    app().request(`/api/namespaces/default/runs/${left}/steps/${step}/retry`, {
      method: 'POST',
      headers: BOARD,
      body: JSON.stringify(body),
    });
  for (const [step, body, unanswered] of [
    ['worded', { mode: 'continue', message: 'Again.' }, [cut.title]],
    ['rechecked', { mode: 'recheck' }, undefined],
    ['approved', { mode: 'continue', message: 'Again.' }, undefined],
  ] as const) {
    const res = await post(step, body);
    assert.equal(res.status, 202, `${step}: ${await res.clone().text()}`);
    assert.deepEqual(((await res.json()) as RunAsked).unanswered, unanswered, step);
  }
});
