/**
 * What a factory's Stats page reads for its Steps tab, typed by `objects`: the steps of a week as the round-2 target draws them, a
 * range that counted nothing, and the handler that answers `GET /api/stats` for `view=steps` alone and leaves every other read to the
 * next handler.
 */
import { http, HttpResponse } from 'msw';
import type { StatsSteps } from 'objects';
import type { StatsAnswer } from './stats';
import { refusal } from './refusal';

const MINUTE = 60_000;
const GI = 2 ** 30;

/** What a step with no check, no denial and no memory carries. */
const BARE = {
  costTries: 0,
  checks: { passed: 0, refused: 0, unfinished: 0 },
  denials: [],
  checkRows: [],
  memory: null,
} satisfies Partial<StatsSteps['steps'][number]>;

/** A week of six steps, in the api's order, each against the week before. */
export const statsStepsWeek = {
  view: 'steps',
  from: '2026-12-05',
  to: '2026-12-11',
  filters: { factory: 'nemia' },
  unreadable: [],
  before: { from: '2026-11-28', to: '2026-12-04' },
  steps: [
    {
      ...BARE,
      step: 'intake',
      agent: 'iris',
      workflows: ['intake'],
      tries: 49,
      costUsd: 118,
      costTries: 49,
      ranMs: 540 * MINUTE,
      gateWaitMs: 12 * MINUTE,
      deniedPerTry: 2.62,
      denials: [{ call: 'cd', count: 80, runs: 30 }],
      memory: { tries: 49, measured: 49, medianBytes: 1.1 * GI, p90Bytes: 1.8 * GI, maxBytes: 2.4 * GI, askedBytes: 2 * GI, aboveAsked: 6, inUse: { measured: 49, medianBytes: 0.8 * GI, p90Bytes: 1.4 * GI, maxBytes: 1.9 * GI, aboveAsked: 2 } },
      before: { tries: 40, costUsd: 90, ranMs: 400 * MINUTE, gateWaitMs: 10 * MINUTE, deniedPerTry: 0.88 },
    },
    {
      ...BARE,
      step: 'design',
      agent: 'seldon',
      workflows: ['build'],
      tries: 80,
      costUsd: 221,
      costTries: 80,
      ranMs: 1400 * MINUTE,
      gateWaitMs: 45 * MINUTE,
      deniedPerTry: 0.47,
      denials: [{ call: 'git', count: 20, runs: 12 }],
      memory: { tries: 80, measured: 80, medianBytes: 1.6 * GI, p90Bytes: 2.5 * GI, maxBytes: 3.4 * GI, askedBytes: 2 * GI, aboveAsked: 22, inUse: { measured: 80, medianBytes: 1.2 * GI, p90Bytes: 2 * GI, maxBytes: 2.9 * GI, aboveAsked: 9 } },
      before: { tries: 90, costUsd: 240, ranMs: 1500 * MINUTE, gateWaitMs: 50 * MINUTE, deniedPerTry: 0.5 },
    },
    {
      ...BARE,
      step: 'implement',
      agent: 'grace',
      workflows: ['build', 'quick'],
      tries: 370,
      costUsd: 930,
      costTries: 370,
      ranMs: 9100 * MINUTE,
      gateWaitMs: 0,
      deniedPerTry: 0.45,
      checks: { passed: 300, refused: 70, unfinished: 0 },
      checkRows: [
        { workflow: 'build', check: 'local check', count: 200, medianMs: 4 * MINUTE, p90Ms: 9 * MINUTE, refused: 0.29 },
        { workflow: 'build', check: 'ci', count: 180, medianMs: 11 * MINUTE, p90Ms: 20 * MINUTE, refused: 0.56 },
        { workflow: 'quick', check: 'ci', count: 40, medianMs: 9 * MINUTE, p90Ms: 15 * MINUTE, refused: 0.4 },
      ],
      denials: [
        { call: 'cd', count: 41, runs: 26 },
        { call: 'git', count: 30, runs: 18 },
        { call: 'ls', count: 22, runs: 15 },
        { call: 'npm', count: 9, runs: 6 },
        { call: 'find', count: 4, runs: 3 },
      ],
      memory: { tries: 294, measured: 294, medianBytes: 2.2 * GI, p90Bytes: 5.1 * GI, maxBytes: 7.6 * GI, askedBytes: 2 * GI, aboveAsked: 147, inUse: { measured: 294, medianBytes: 1.8 * GI, p90Bytes: 4.2 * GI, maxBytes: 6.5 * GI, aboveAsked: 101 } },
      before: { tries: 330, costUsd: 800, ranMs: 8000 * MINUTE, gateWaitMs: 0, deniedPerTry: 0.4 },
    },
    {
      ...BARE,
      step: 'review',
      agent: 'agora',
      workflows: ['build', 'quick'],
      tries: 147,
      costUsd: 205,
      costTries: 147,
      ranMs: 2200 * MINUTE,
      gateWaitMs: 8 * MINUTE,
      deniedPerTry: 0.2,
      memory: { tries: 147, measured: 140, medianBytes: 0.9 * GI, p90Bytes: 1.4 * GI, maxBytes: 1.9 * GI, askedBytes: 2 * GI, aboveAsked: 0, inUse: { measured: 140, medianBytes: 0.6 * GI, p90Bytes: 1 * GI, maxBytes: 1.3 * GI, aboveAsked: 0 } },
      before: { tries: 150, costUsd: 210, ranMs: 2300 * MINUTE, gateWaitMs: 9 * MINUTE, deniedPerTry: 0.25 },
    },
    {
      ...BARE,
      step: 'land',
      agent: 'otto',
      workflows: ['build', 'quick'],
      tries: 83,
      costUsd: 22,
      costTries: 83,
      ranMs: 300 * MINUTE,
      gateWaitMs: 2 * MINUTE,
      deniedPerTry: 0,
      checks: { passed: 83, refused: 0, unfinished: 0 },
      checkRows: [{ workflow: 'build', check: 'merge', count: 83, medianMs: MINUTE, p90Ms: 3 * MINUTE, refused: 0 }],
      memory: { tries: 83, measured: 83, medianBytes: 0.3 * GI, p90Bytes: 0.4 * GI, maxBytes: 0.5 * GI, askedBytes: 1 * GI, aboveAsked: 0, inUse: { measured: 0, medianBytes: null, p90Bytes: null, maxBytes: null, aboveAsked: 0 } },
      before: { tries: 80, costUsd: 20, ranMs: 280 * MINUTE, gateWaitMs: 2 * MINUTE, deniedPerTry: 0 },
    },
    {
      ...BARE,
      step: 'door',
      agent: 'usher',
      workflows: ['front-door'],
      tries: 12,
      costUsd: 0.06,
      costTries: 12,
      ranMs: 24 * MINUTE,
      gateWaitMs: null,
      deniedPerTry: 0,
      before: null,
    },
  ],
  sessions: [
    {
      kind: 'agent',
      name: 'nemia',
      factory: null,
      memory: { tries: 6, measured: 6, medianBytes: 1.9 * GI, p90Bytes: 3.1 * GI, maxBytes: 3.1 * GI, askedBytes: 1 * GI, aboveAsked: 5, inUse: { measured: 6, medianBytes: 0.9 * GI, p90Bytes: 1.6 * GI, maxBytes: 1.6 * GI, aboveAsked: 2 } },
    },
    {
      kind: 'program',
      name: 'watch-the-continuous-integration',
      factory: 'nemia',
      memory: { tries: 14, measured: 14, medianBytes: 0.2 * GI, p90Bytes: 0.3 * GI, maxBytes: 0.4 * GI, askedBytes: 0.25 * GI, aboveAsked: 3, inUse: { measured: 14, medianBytes: 0.1 * GI, p90Bytes: 0.2 * GI, maxBytes: 0.2 * GI, aboveAsked: 0 } },
    },
    {
      kind: 'program',
      name: 'land',
      factory: 'nemia',
      memory: { tries: 2, measured: 2, medianBytes: 0.2 * GI, p90Bytes: 0.2 * GI, maxBytes: 0.2 * GI, askedBytes: 0.25 * GI, aboveAsked: 0, inUse: { measured: 0, medianBytes: null, p90Bytes: null, maxBytes: null, aboveAsked: 0 } },
    },
  ],
} satisfies StatsSteps;

/** The address's `row` of the first step and of the one with checks, which a story names. */
export const FIRST_ROW = 'intake.iris';
export const CHECKED_ROW = 'implement.grace';

/** A range that counted nothing: no rows, no window before. */
export const statsStepsEmpty = { ...statsStepsWeek, steps: [], sessions: [], before: null } satisfies StatsSteps;

/** A range in which no step ran, and the long-lived sessions did. */
export const statsStepsSessionsOnly = { ...statsStepsEmpty, sessions: statsStepsWeek.sessions } satisfies StatsSteps;

/** `steps` as it reads for the days a request asks for. */
const askedFor = (steps: StatsSteps, from: string | null, to: string | null) => ({ ...steps, from: from ?? steps.from, to: to ?? steps.to });

/**
 * The handler of a Stats page's Steps tab: `GET /api/stats` answered as `answer` says where it asks `view=steps`, and left to the next
 * handler for every other view.
 * @param answer What the steps read does: answers it, never answers (`'out'`), or is refused with a 500 (`'refused'`).
 */
export const statsStepsHandlers = (answer: StatsSteps | Exclude<StatsAnswer, object>) => [
  http.get('/api/stats', ({ request }) => {
    const asked = new URL(request.url).searchParams;
    if (asked.get('view') !== 'steps') return undefined;
    return answer === 'out'
      ? new Promise<never>(() => {})
      : answer === 'refused'
        ? HttpResponse.json(refusal(500, 'the store could not be read: run nemia doctor'), { status: 500 })
        : HttpResponse.json(askedFor(answer, asked.get('from'), asked.get('to')));
  }),
];
