/**
 * What a factory's Stats page reads, typed by `objects`: the overview of a week with the figures of the round-2 target, the overview of a
 * range that counted nothing, and the handlers that answer `GET /api/stats` and the quota read, or leave the stats read out or refused.
 */
import { http, HttpResponse } from 'msw';
import type { StatsFactories, StatsIdle, StatsOverview } from 'objects';
import type { Quota } from '@/lib/api/quota';
import { asksIdle, idleAnswer, idleUnmeasured, idleWeek } from './idle';
import { partsAt } from './parts';
import { refusal } from './refusal';

/** The headline of a day or a window that counted nothing. */
const NOTHING = {
  runs: 0,
  merged: null,
  rounds: null,
  costPerMerged: null,
  timePerMerged: null,
  tries: 0,
  refused: 0,
  gateWaitMs: null,
  deniedPerTry: null,
  skillsPerTry: null,
  spentUsd: null,
  costPerRun: null,
  timePerRun: null,
  clock: null,
} satisfies StatsOverview['range'];

/** The runs of each day, the window before and then the week; the figures of a card's line follow them. */
const RUNS_PER_DAY = [30, 28, 25, 31, 24, 22, 10, 14, 12, 20, 8, 15, 9, 13] as const;

const MINUTE = 60_000;

/** A headline's time over `minutes` at work: its clock, a fifth of them checks, an hour of waits beside them, and the time per run. */
const worked = (minutes: number) => {
  const checksMs = Math.floor(minutes / 5) * MINUTE;
  return {
    timePerRun: minutes * MINUTE,
    clock: {
      wallMs: (minutes + 60) * MINUTE,
      sessionsMs: minutes * MINUTE - checksMs,
      checksMs,
      personMs: 12 * MINUTE,
      slotMs: 5 * MINUTE,
      runsMs: 40 * MINUTE,
      cardsMs: 0,
      restMs: 3 * MINUTE,
    },
  } satisfies Pick<StatsOverview['range'], 'timePerRun' | 'clock'>;
};

/** The days of the two windows, 28 Nov to 4 Dec before and 5 to 11 Dec now, each with the figures a card draws a line of. */
const DAYS = RUNS_PER_DAY.map((runs, at) => ({
  ...NOTHING,
  day: new Date(Date.UTC(2026, 10, 28 + at)).toISOString().slice(0, 10),
  runs,
  costPerRun: at < 7 ? 12 + at : 14 + (at % 4) * 2,
  ...worked(at < 7 ? 100 + at * 10 : 200 + (at % 5) * 60),
  gateWaitMs: at < 7 ? 3 * MINUTE : (at % 3) * 40 * MINUTE,
})) satisfies StatsOverview['days'];

/** A week of a factory with five steps, six agents, four insights, one quota window and four days of changes, as the target draws it. */
export const statsOverviewWeek = {
  view: 'overview',
  from: '2026-12-05',
  to: '2026-12-11',
  filters: { factory: 'nemia' },
  unreadable: [],
  before: { from: '2026-11-28', to: '2026-12-04' },
  range: {
    ...NOTHING,
    runs: 91,
    merged: 80,
    tries: 741,
    refused: 120,
    spentUsd: 1496,
    costPerRun: 16.39,
    ...worked(306),
    gateWaitMs: 70 * MINUTE,
    deniedPerTry: 0.82,
  },
  previous: { ...NOTHING, runs: 175, merged: 160, tries: 1200, spentUsd: 2347, costPerRun: 13.43, ...worked(137), gateWaitMs: 3 * MINUTE },
  days: DAYS,
  steps: [
    { step: 'intake', agent: 'iris', tries: 49, costUsd: 118, checks: { passed: 0, refused: 0, unfinished: 0 } },
    { step: 'design', agent: 'seldon', tries: 80, costUsd: 221, checks: { passed: 0, refused: 0, unfinished: 0 } },
    { step: 'implement', agent: 'grace', tries: 370, costUsd: 930, checks: { passed: 300, refused: 70, unfinished: 0 } },
    { step: 'review', agent: 'agora', tries: 147, costUsd: 205, checks: { passed: 0, refused: 0, unfinished: 0 } },
    { step: 'land', agent: 'otto', tries: 83, costUsd: 22, checks: { passed: 83, refused: 0, unfinished: 0 } },
  ],
  agents: [
    { agent: 'iris', tries: 49, deniedPerTry: 2.62, before: 0.88 },
    { agent: 'seldon', tries: 80, deniedPerTry: 0.47, before: 0.5 },
    { agent: 'grace', tries: 370, deniedPerTry: 0.45, before: 0.4 },
    { agent: 'agora', tries: 147, deniedPerTry: 0.2, before: 0.25 },
    { agent: 'otto', tries: 83, deniedPerTry: 0, before: 0 },
    { agent: 'usher', tries: 12, deniedPerTry: 0, before: null },
  ],
  marks: [
    { day: '2026-12-09', kind: 'agent', name: 'agora', run: 'r-1', since: 'r-0' },
    { day: '2026-12-09', kind: 'skill', name: 'implement-a-change', run: 'r-1', since: 'r-0' },
    { day: '2026-12-09', kind: 'skill', name: 'review-a-change', run: 'r-1', since: 'r-0' },
    { day: '2026-12-09', kind: 'skill', name: 'write-a-spec', run: 'r-1', since: 'r-0' },
    { day: '2026-12-07', kind: 'agent', name: 'iris', run: 'r-2', since: 'r-0' },
    { day: '2026-12-07', kind: 'skill', name: 'ds-build', run: 'r-2', since: 'r-0' },
    { day: '2026-12-07', kind: 'skill', name: 'ds-theme', run: 'r-2', since: 'r-0' },
    { day: '2026-12-06', kind: 'skill', name: 'write-a-spec', run: 'r-3', since: 'r-0' },
  ],
  insights: [
    {
      rule: 'agent-blocked-more',
      kind: 'access',
      action: 'review-access',
      finding: 'iris gets blocked far more often: 2.62 times per try, up from 0.88.',
      detail: 'Mostly cd, git and ls. iris was edited on Dec 7.',
      agent: 'iris',
      step: null,
      call: null,
    },
    {
      rule: 'runs-slower',
      kind: 'speed',
      action: 'see-runs',
      finding: 'Runs take more than twice as long: 5h 06m, up from 2h 17m.',
      detail: 'The 7 runs on Dec 9 averaged 27h each, and approvals waited 1h 10m on average (3m last week).',
      agent: null,
      step: null,
      call: null,
    },
    {
      rule: 'checks-fail',
      kind: 'quality',
      action: 'see-checks',
      finding: "Most build changes fall their checks: 69% of Implement's checks failed.",
      detail: 'CI fails 56% of the time, the local check 29%. In quick it is 40%.',
      agent: null,
      step: 'implement',
      call: null,
    },
    {
      rule: 'call-blocked-often',
      kind: 'access',
      action: 'allow',
      finding: 'grace was blocked from cd 41 times while implementing.',
      detail: 'Allowing it, or one line in the implement-a-change skill, saves a turn each time.',
      agent: 'grace',
      step: 'implement',
      call: 'cd',
    },
  ],
  quota: [{ harness: 'claude', window: 'seven_day', latest: 24, peak: 99 }],
  factory: { workflows: 5, agents: 7 },
} satisfies StatsOverview;

/** A range that counted nothing: no figure, no window before, no rows. */
export const statsOverviewEmpty = {
  ...statsOverviewWeek,
  range: NOTHING,
  previous: null,
  before: null,
  days: [],
  steps: [],
  agents: [],
  marks: [],
  insights: [],
  quota: [],
  factory: { workflows: 0, agents: 0 },
} satisfies StatsOverview;

/** The quota the live read answers: the week's window, labelled as the harness names it. */
const QUOTA: Quota = {
  state: 'fresh',
  askedAt: '2026-12-11T10:00:00.000Z',
  ageMs: 60_000,
  againAt: '2026-12-11T10:05:00.000Z',
  subscription: 'max',
  windows: [
    { key: 'five_hour', label: '5-hour', usedPercentage: 12, resetsAt: '2026-12-11T14:00:00.000Z', reset: false, marked: false },
    { key: 'seven_day', label: 'weekly', usedPercentage: 24, resetsAt: '2026-12-15T10:00:00.000Z', reset: false, marked: false },
  ],
  last: null,
  stale: false,
  keepMs: 300_000,
  markAt: 80,
  said: null,
};

/** A UTC day, `YYYY-MM-DD`, moved by `days` days. */
const shifted = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * `overview` as it reads for the range a request asks: every day it holds moved by the days the request's last day is from its own, so
 * the page's window (worked out from the clock, which is not the fixture's) holds the days the fixture draws, whenever it is drawn.
 */
const askedFor = (overview: StatsOverview, from: string | null, to: string | null) => {
  const by = to === null ? 0 : Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${overview.to}T00:00:00Z`)) / 86_400_000);
  return {
    ...overview,
    from: from ?? overview.from,
    to: to ?? overview.to,
    before: overview.before === null ? null : { from: shifted(overview.before.from, by), to: shifted(overview.before.to, by) },
    days: overview.days.map((day) => ({ ...day, day: shifted(day.day, by) })),
    marks: overview.marks.map((mark) => ({ ...mark, day: shifted(mark.day, by) })),
  } satisfies StatsOverview;
};

/** What a story's stats read does: answers `answer`, never answers (`'out'`), or is refused with a 500 (`'refused'`). */
export type StatsAnswer = StatsOverview | 'out' | 'refused';

/**
 * The handlers of a Stats page's reads: `GET /api/stats` answered as `answer` says, and the quota the panel names its limit by.
 * @param answer What the stats read does.
 * @param quota What the quota read answers; none by default draws the week's window.
 */
export const statsHandlers = (answer: StatsAnswer, quota: Quota = QUOTA) => [
  http.get('/api/stats', ({ request }) => {
    const asked = new URL(request.url).searchParams;
    return answer === 'out'
      ? new Promise<never>(() => {})
      : answer === 'refused'
        ? HttpResponse.json(refusal(500, 'the store could not be read: run nemia doctor'), { status: 500 })
        : asksIdle(request)
          ? idleAnswer(request, answer === statsOverviewEmpty ? idleUnmeasured : idleWeek)
        : HttpResponse.json(askedFor(answer, asked.get('from'), asked.get('to')));
  }),
  partsAt('/api/daemon', { quota }),
];

/** What a factory of the page across factories counted over the week: `runs` runs at `cost` dollars each. */
const factoryWeek = (runs: number, cost: number | null, minutes: number) =>
  ({
    ...NOTHING,
    runs,
    merged: runs,
    tries: runs * 8,
    spentUsd: cost === null ? null : Math.round(runs * cost),
    costPerRun: cost,
    ...worked(minutes),
    gateWaitMs: 12 * MINUTE,
  }) satisfies StatsFactories['range'];

/** Three factories over a week: the first spent most and doubled its runs, one is new to the range, one has no spend measured. */
export const statsAcrossWeek = {
  view: 'factories',
  from: '2026-12-05',
  to: '2026-12-11',
  filters: {},
  unreadable: [],
  before: { from: '2026-11-28', to: '2026-12-04' },
  range: statsOverviewWeek.range,
  previous: statsOverviewWeek.previous,
  days: statsOverviewWeek.days,
  factories: [
    { factory: 'nemia', range: factoryWeek(60, 18, 300), before: factoryWeek(30, 14, 240) },
    { factory: 'hiring', range: factoryWeek(21, 9, 120), before: null },
    { factory: 'notes', range: factoryWeek(10, null, 45), before: factoryWeek(12, null, 50) },
  ],
  machine: {
    pass: { p50: 40, p95: 120 },
    runs: 700,
    reads: 30,
    load: { p95: 1.2, max: 2.4 },
    queued: 4,
    waitMs: 14 * MINUTE,
    checkLoad: 0.8,
    quota: [{ harness: 'claude', window: 'seven_day', latest: 24, peak: 99 }],
  },
} satisfies StatsFactories;

/** One factory only: the totals are its own row's, and each day's figures are cut to match. */
const ONLY = statsAcrossWeek.factories[0];
export const statsAcrossOne = {
  ...statsAcrossWeek,
  range: ONLY.range,
  previous: ONLY.before,
  days: statsAcrossWeek.days.map((day, at) => ({
    ...day,
    runs: Math.round((day.runs * ONLY.range.runs) / statsOverviewWeek.range.runs),
    costPerRun: at < 7 ? (ONLY.before?.costPerRun ?? null) : ONLY.range.costPerRun,
  })),
  factories: [ONLY],
} satisfies StatsFactories;

/** A range with no run: no row, no window before and nothing measured on the machine. */
export const statsAcrossEmpty = {
  ...statsAcrossWeek,
  range: NOTHING,
  previous: null,
  before: null,
  days: [],
  factories: [],
  machine: { ...statsAcrossWeek.machine, queued: null, waitMs: null, quota: [] },
} satisfies StatsFactories;

/** The week's idle time of the factories `answer` names, and nothing measured where it names none. */
const idleOfThose = (answer: StatsFactories) => {
  const named = new Set(answer.factories.map((one) => one.factory));
  return named.size === 0 ? idleUnmeasured : { ...idleWeek, factories: idleWeek.factories.filter((one) => named.has(one.factory)) };
};

/**
 * The handlers of the page across factories: `GET /api/stats` answered as `answer` says, moved to the days the request asks for as the
 * Overview's are, and the quota the panel names its limit by.
 * @param answer What the stats read does.
 * @param idle The idle time answered: the week's, of the factories `answer` names, where none is given.
 */
export const acrossHandlers = (answer: StatsFactories | 'out', idle?: StatsIdle) => [
  http.get('/api/stats', ({ request }) => {
    const asked = new URL(request.url).searchParams;
    if (answer === 'out') return new Promise<never>(() => {});
    if (asksIdle(request)) return idleAnswer(request, idle ?? idleOfThose(answer));
    const moved = askedFor({ ...statsOverviewWeek, ...answer, view: 'overview' } as unknown as StatsOverview, asked.get('from'), asked.get('to'));
    return HttpResponse.json({ ...answer, from: moved.from, to: moved.to, before: moved.before, days: moved.days });
  }),
  partsAt('/api/daemon', { quota: QUOTA }),
];
