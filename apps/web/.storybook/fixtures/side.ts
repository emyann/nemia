import type { RunDetail, StepView } from '@/lib/runView';
import { AT, ENDED, CODES, PLAN, measured, runOf, stepOf, tryOf } from './steps';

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

/** What a try used, of which only its cost is known. */
export const usedAt = (cost: number) =>
  ({
    usage: null,
    used: '',
    cost: `$${cost.toFixed(2)}`,
    costUsd: cost,
    apiMs: null,
    toolMs: null,
    read: null,
    peak: null,
    rebuilt: 0,
  }) satisfies NonNullable<StepView['used']>;

/** How long a try ran itself, from `spawnedAt` to `endedAt`, null while it runs, and that in words. */
export const ranAt = (spawnedAt: string, endedAt: string | null, said: string) =>
  ({ spawnedAt, endedAt, ms: endedAt === null ? null : Date.parse(endedAt) - Date.parse(spawnedAt), said }) satisfies StepView['timeline'][number]['ran'];

/** A try's time on the clock, with how long it ran and what it cost itself, or, with no cost, in the session of an earlier try. */
export const clock = (n: number, cost: number | null, sessionOf: number | null = null, said: string | null = null) =>
  ({
    try: n,
    round: 1,
    session: null,
    sessionOf,
    said,
    check: null,
    ran: cost === null ? null : ranAt(AT, ENDED, '4m30s'),
    used: cost === null ? null : usedAt(cost),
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
const caps = (from: 'proposed' | 'approved') => ({
  from,
  steps: [
    { step: 'implement', usd: 14, said: '$14', why: 'A contract and four parts with their stories.', workflow: 10, above: true, measured: null, spent: 0 },
    { step: 'review', usd: 6, said: '$6', why: null, workflow: null, above: false, measured: null, spent: 0 },
  ],
  said: 'Most it may cost: $20',
  spent: { usd: 0, said: '$0.00' },
  rest: { usd: 0, uncapped: [] },
});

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
