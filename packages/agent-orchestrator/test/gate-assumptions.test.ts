/**
 * What the gate's contract (`contracts/gate.contract.ts`) assumes of code the verifier does not read holds of the real code: the run's
 * words (`runWords`) read a step `awaiting approval` only where it is gated, and only while the try it is on is unapproved — on a gated
 * table condition whose table answered, the same once approved, a filed gated step at its gate,
 * and a workflow with no routing; and that a step's field names it by its key in the run's steps. `npm run contracts` proves
 * `approvalRefusal` given these; this file is what makes them more than a claim.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { brokenOn } from '@emyann/tsverify';
import { stepFieldIsItsKey, theRunsWords } from '../contracts/gate.contract.ts';
import type { Closeout } from '../src/closeout/closeout.ts';
import type { RepositoryRun, Run, TaskPhase } from '../src/record/record.ts';
import type { StepSpec } from '../src/step/step.ts';
import { phases, run, step } from './assessed.ts';

const TRIAGE: StepSpec[] = [
  step('plan'),
  {
    ...step('triage', ['plan']),
    kind: 'condition' as const,
    routes: { web: ['build-web'], backend: ['build-backend'] },
    route: { kind: 'table', from: 'plan.surface', table: { web: 'web', backend: 'backend' } },
  },
  step('build-web', ['triage']),
  step('build-backend', ['triage']),
];
const PLANNED: StepSpec[] = [step('plan'), step('implement', ['plan'])];
const ENDING: StepSpec[] = [step('implement'), { ...step('land', ['implement']), gate: true }];

const done = (surface?: string) =>
  ({
    outcome: 'done',
    summary: 's',
    artifacts: [],
    ...(surface === undefined ? {} : { output: { surface } }),
  }) satisfies Closeout;
const said = (surface: string) => (name: string) => (name === 'plan' ? done(surface) : undefined);
const approval = (name: string) => ({ step: name, try: 1, at: '2026-11-05T17:00:00.000Z' });
const asked = () => true;

type Input = [
  readonly StepSpec[],
  Run,
  (taskId: string) => TaskPhase,
  (step: string) => Closeout | undefined,
  () => boolean,
  () => undefined,
  () => undefined,
];
const input = (steps: StepSpec[], r: Run, p: (id: string) => TaskPhase, c: (s: string) => Closeout | undefined) =>
  [steps, r, p, c, asked, () => undefined, () => undefined] satisfies Input;

test("the run's words read awaiting approval only at a gate, and only while its try is unapproved", () => {
  const triage = (extra: Partial<RepositoryRun> = {}) =>
    run({ plan: 't1', triage: null, 'build-web': null, 'build-backend': null }, { gates: ['triage'], ...extra });
  const planDone = phases({ t1: 'succeeded' });
  const inputs: Input[] = [
    input(TRIAGE, triage(), planDone, said('web')),
    input(TRIAGE, triage({ approvals: [approval('triage')] }), planDone, said('web')),
    input(TRIAGE, triage({ gates: undefined }), planDone, said('web')),
    input(TRIAGE, triage(), phases({ t1: 'running' }), said('web')),
    input(TRIAGE, triage(), planDone, said('mobile')),
    input(PLANNED, run({ plan: 't1', implement: null }, { gates: ['plan'] }), planDone, () => done()),
    input(PLANNED, run({ plan: 't1', implement: null }, { gates: ['plan'], approvals: [approval('plan')] }), planDone, () => done()),
    input(ENDING, run({ implement: 't1', land: null }), planDone, () => done()),
    input(ENDING, run({ implement: 't1', land: null }, { approvals: [approval('land')] }), planDone, () => done()),
    input(PLANNED, run({ plan: 't1', implement: null }), planDone, () => done()),
  ];
  assert.deepEqual(
    brokenOn(theRunsWords, inputs as never).map((b) => b.law),
    [],
  );
});

test("a step's field is its name in the run's steps, as the contract declares", () => {
  const inputs = [
    ['plan', undefined],
    ['', undefined],
    ['a b', 'after'],
    ['build-web', undefined],
  ];
  assert.deepEqual(
    brokenOn(stepFieldIsItsKey, inputs as never).map((b) => b.law),
    [],
  );
});
