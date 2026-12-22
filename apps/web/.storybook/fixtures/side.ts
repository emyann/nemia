import type { RunDetail, StepView } from '@/lib/runView';
import { CODES, PLAN, measured, runOf, stepOf, tryOf } from './steps';

/** The frozen spec of a step: its agent, model, effort, and what it consumes and produces. */
export const specOf = (agent: string, consumes: string[], produces: string | null, model: string | null, effort: string | null) =>
  ({
    after: [],
    consumes,
    produces,
    loop: null,
    rounds: null,
    harness: null,
    model,
    effort,
    context: null,
    place: null,
    resume: null,
    fence: null,
    sandbox: null,
    tools: null,
    deadlineSeconds: null,
    agent,
  }) satisfies NonNullable<StepView['spec']>;

/** A try's time on the clock, with what its session cost, or sharing the session of an earlier try. */
export const clock = (n: number, cost: number | null, sessionOf: number | null = null, said: string | null = null) =>
  ({
    try: n,
    round: 1,
    session: null,
    sessionOf,
    said,
    check: null,
    used: {
      usage: null,
      used: '',
      cost: cost === null ? '' : `$${cost}`,
      costUsd: cost,
      apiMs: null,
      toolMs: null,
      read: null,
      peak: null,
      rebuilt: 0,
    },
    skills: null,
  }) satisfies StepView['timeline'][number];

/** The run's steps `taken` ← `design`: the step `taker` is picked, `maker` done before it. */
export function twoSteps(maker: StepView, taker: StepView, loop = false) {
  const run = runOf(taker);
  return {
    ...run,
    steps: [maker, taker],
    graph: {
      roots: [maker.name],
      edges: loop ? [{ from: maker.name, to: taker.name, kind: 'loop', thing: 'findings', rounds: 3 }] : [],
      handoffs: [{ from: maker.name, to: taker.name, thing: 'spec' }],
      nodes: [
        { name: maker.name, kind: 'step' },
        { name: taker.name, kind: 'step' },
      ],
    },
  } as unknown as RunDetail;
}

/** The caps a gate proposes or set for the steps after it. */
export const caps = (from: 'proposed' | 'approved') => ({
  from,
  steps: [
    { step: 'implement', usd: 14, said: '$14', why: 'A contract and four parts with their stories.', workflow: 10, above: true, measured: null, spent: 0 },
    { step: 'review', usd: 6, said: '$6', why: null, workflow: null, above: false, measured: null, spent: 0 },
  ],
  said: 'Most it may cost: $20',
  spent: { usd: 0, said: '$0.00' },
  rest: { usd: 0, uncapped: [] },
});

export const intake = {
  ...measured(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)])),
  name: 'intake',
  spec: specOf('listener', [], 'idea', null, null),
};

/** A design step, done, its caps set and a person's answer to its first try, which asked. */
export const design = (() => {
  const asked = {
    ...tryOf(1, CODES.done, true, { ...PLAN, outcome: 'blocked', summary: 'Which shape?', needs: 'A choice.', questions: [] }, false),
  };
  const second = {
    ...tryOf(2, CODES.done, true, PLAN),
    answer: 'The first one.',
    answeredBy: { kind: 'user', user: 'operator', token: 'ops' },
  } as const;
  return {
    ...measured(stepOf(CODES.done, [asked, second])),
    spec: specOf('planner', ['idea'], 'spec', 'opus', 'high'),
    gate: {
      awaiting: false,
      approval: { try: 2, at: '2026-10-12T17:09:00.000Z', message: null },
      budgets: caps('approved'),
    },
    timeline: [clock(1, 1.1), clock(2, 0.4)],
  } satisfies StepView;
})();

/** An implement step that took a loop's findings and ran four tries, one on another try's session: no cost of its own on it. */
export const implement = (() => {
  const tries = [1, 2, 3, 4].map((n) =>
    tryOf(
      n,
      CODES.done,
      true,
      { ...PLAN, summary: `Try ${n} said this.`, output: { ...PLAN.output, commit: `abc${n}def` }, shapes: { commit: 'commit' } },
      n === 4,
    ),
  );
  return {
    ...measured(stepOf(CODES.done, tries)),
    name: 'implement',
    spec: specOf('builder', ['spec'], 'change', null, null),
    note: 'round 2 of 3',
    timeline: [clock(1, 3.1), clock(2, 2.2), clock(3, null, 2, 'It answered try 2’s session.'), clock(4, 1.5)],
  } satisfies StepView;
})();

