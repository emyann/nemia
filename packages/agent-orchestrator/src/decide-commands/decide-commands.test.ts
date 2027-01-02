/**
 * The commands `nemia decide` offers (`choicesOf`): each merge of the base a loop would take, a gate's approval and send-backs, and
 * merge it and drop it, read it or forget it by the run's place — none on a run that awaits nobody. And who gave a person's word, said
 * after its line (`saidBy`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { decidedWords } from 'objects';
import { choicesOf, type DecideCommand } from './decide-commands.ts';
import type { Decision } from '../decide/decide.ts';
import { saidBy } from '../decide/decide.verb.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';

const STEPS: StepSpec[] = [
  { name: 'plan', kind: 'step' as const, after: [], body: 'Plan it.' },
  { name: 'implement', kind: 'step' as const, after: ['plan'], body: 'Build it.' },
];

const RUN = {
  id: 'r-1',
  workspace: '/code/app',
  brief: 'b',
  workflowDir: '/wf',
  createdAt: '2026-10-02T00:00:00.000Z',
  repo: '/code/app',
  baseRef: 'abc',
  branch: 'main',
  isolate: true,
  steps: { plan: { taskId: 't-plan', branch: 'wf/r-1/plan' }, implement: { taskId: 't-impl', branch: 'wf/r-1/implement' } },
} as unknown as Run;

/** A run awaiting a person on `branches`, with `more` of what it awaits. */
const awaiting = (more: Partial<Extract<Decision, { kind: 'awaiting' }>> = {}) =>
  ({
    kind: 'awaiting',
    outcome: 'waiting',
    branches: ['wf/r-1/implement'],
    failed: [],
    awaitingAnswer: [],
    failedCheck: [],
    unfinishedCheck: [],
    unsigned: [],
    unverified: [],
    exhausted: [],
    overBudget: [],
    budgetExhausted: [],
    denied: [],
    awaitingApproval: [],
    direct: false,
    ...more,
  }) satisfies Decision;

/** What a person reads of each choice. */
const read = (choices: readonly DecideCommand[]) => choices.map(({ label, command, said, step }) => ({ label, command, said, step }));

describe('choicesOf', () => {
  test('the answers come first, then each merge of the base, each served as an act; what git does is yours to type', () => {
    const answer: DecideCommand = { label: 'answer', command: 'nemia retry r-1 plan', act: null, said: null, step: 'plan' };
    const base = { command: 'refresh', args: { runId: { value: 'r-1' }, step: { value: 'implement' }, base: { value: true } } } as const;
    const choices = choicesOf(STEPS, RUN, awaiting(), [answer], [{ step: 'implement', act: base, said: 'conflicts with main' }]);
    assert.deepEqual(
      choices.map((c) => [c.label, c.command, c.act?.command ?? null, c.step]),
      [
        ['answer', answer.command, null, 'plan'],
        ['refresh', 'nemia refresh r-1 implement --base', 'refresh', 'implement'],
        ['merge it', 'git -C /code/app merge --no-ff wf/r-1/implement', null, null],
        ['drop it', 'git -C /code/app branch -D wf/r-1/implement', null, null],
      ],
    );
  });
  test('a step waiting at its gate is offered its approval and a send-back, in the order of the steps; an unrun one sends back to what it waits on', () => {
    const unrun = { ...RUN, steps: { ...RUN.steps, implement: { taskId: null } } } as unknown as Run;
    const choices = choicesOf(STEPS, unrun, awaiting({ awaitingApproval: ['implement', 'plan'] }), [], []).slice(0, 4);
    assert.ok(choices.every((c) => c.act?.line === c.command));
    assert.deepEqual(read(choices), [
      {
        label: 'approve',
        command: 'nemia approve r-1 plan',
        said: 'plan waits at its gate — with words: nemia approve r-1 plan --message "<words>"',
        step: 'plan',
      },
      { label: 'send back', command: "nemia retry r-1 plan --message '<objection>'", said: null, step: 'plan' },
      {
        label: 'approve',
        command: 'nemia approve r-1 implement',
        said: 'implement waits at its gate — with words: nemia approve r-1 implement --message "<words>"',
        step: 'implement',
      },
      { label: 'send back', command: "nemia retry r-1 plan --message '<objection>'", said: null, step: 'plan' },
    ]);
  });
  test('a direct run is offered to read it', () => {
    assert.deepEqual(read(choicesOf(STEPS, RUN, awaiting({ direct: true }), [], [])), [
      {
        label: 'read it',
        command: 'git -C /code/app diff abc...main',
        said: 'worked directly on main; nothing to merge; the base was abc',
        step: null,
      },
    ]);
  });
  test('a folder run is offered to forget it', () => {
    const folder = { ...RUN, place: { kind: 'folder' }, repo: undefined, baseRef: undefined, branch: undefined } as unknown as Run;
    assert.deepEqual(read(choicesOf(STEPS, folder, awaiting(), [], [])), [
      { label: 'forget it', command: 'nemia delete runs/r-1', said: 'forgets the run with its folders and files', step: null },
    ]);
  });
  for (const [row, decided] of [
    ['a running run is offered nothing', { kind: 'running', waiting: ['implement'] }],
    ['a landed run is offered nothing', { kind: 'merged', branches: ['wf/r-1/implement'] }],
  ] as Array<[string, Decision]>) {
    test(row, () => {
      assert.deepEqual(choicesOf(STEPS, RUN, decided, [{ label: 'answer', command: 'c', act: null, said: null, step: 'plan' }], []), []);
    });
  }
});

test("a person's word at a gate or a loop is followed by who gave it, in the actor's words, and whose decision they say it was; a step whose word names no one is kept as it is", () => {
  const lines = {
    plan: 'approved 10:04Z — "go"',
    review: 'accepted as it stands 10:05Z, its findings open — "fine"',
    ship: 'awaiting approval',
  };
  const actors = {
    plan: { kind: 'user', user: 'owner', token: 'laptop' },
    review: { kind: 'user', user: 'operator', token: 'ops' },
  } as const;
  const decided = { how: 'relayed', of: 'ann' } as const;
  const said = saidBy(lines, (step) => (step === 'plan' || step === 'review' ? { actor: actors[step], decided } : undefined));
  assert.equal(said.plan, `approved 10:04Z — "go" · by owner, on laptop · ${decidedWords(decided)}`);
  assert.ok(
    said.review?.startsWith(`${lines.review} · by `) && said.review.includes('operator') && said.review.includes('ops'),
    said.review,
  );
  assert.equal(said.ship, 'awaiting approval');
});
