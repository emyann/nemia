/** The idle time the stats answer (`view=idle`), typed by `objects`: a week of three factories, never idle, and nothing measured. */
import { http, HttpResponse } from 'msw';
import type { StatsIdle } from 'objects';

const HOUR = 3_600_000;

type Of = StatsIdle['total'];

/** Figures in hours: at work, and idle for each reason. */
const figures = (busy: number, person: number, outside: number, empty: number, held: number) => {
  const idle = person + outside + empty + held;
  return {
    measuredMs: (busy + idle) * HOUR,
    idleMs: idle * HOUR,
    share: busy + idle === 0 ? null : idle / (busy + idle),
    emptyMs: empty * HOUR,
    personMs: person * HOUR,
    outsideMs: outside * HOUR,
    heldMs: held * HOUR,
  } satisfies Of['range'];
};

const of = (range: Of['range'], before: Of['before'], now: Of['now'] = null) => ({ now, range, before, days: [] }) satisfies Of;

const WEEK = { view: 'idle', from: '2026-12-05', to: '2026-12-11', before: { from: '2026-11-28', to: '2026-12-04' } } as const;

/** A week of three factories: all together idle less than any of them, for each of the four reasons. */
export const idleWeek = {
  ...WEEK,
  total: of(figures(143.9, 11.5, 7.25, 4.1, 1.25), figures(130, 20, 10, 8, 0)),
  factories: [
    { factory: 'hiring', ...of(figures(26.2, 60, 20, 61.8, 0), null) },
    { factory: 'nemia', ...of(figures(142.2, 13.4, 7, 4.2, 1.2), figures(128, 22, 10, 8, 0)) },
    { factory: 'notes', ...of(figures(12, 6, 0, 150, 0), figures(10, 8, 0, 150, 0)) },
  ],
} satisfies StatsIdle;

/** A week with work at every moment. */
export const idleNever = { ...WEEK, total: of(figures(168, 0, 0, 0, 0), null), factories: [] } satisfies StatsIdle;

/** A range nothing was measured in, as on the day the measure starts. */
export const idleUnmeasured = { ...WEEK, total: of(figures(0, 0, 0, 0, 0), null), factories: [] } satisfies StatsIdle;

/**
 * The idle answer to a request: `answer` over the days it asks for, kept to the factory it names.
 * @param request The request, whose query is read.
 * @param answer The idle time answered.
 */
export const idleAnswer = (request: Request, answer: StatsIdle) => {
  const asked = new URL(request.url).searchParams;
  const factory = asked.get('ofFactory');
  return HttpResponse.json({
    ...answer,
    from: asked.get('from') ?? answer.from,
    to: asked.get('to') ?? answer.to,
    factories: answer.factories.filter((one) => factory === null || one.factory === factory),
  } satisfies StatsIdle);
};

/** Whether a stats request asks for the idle time. */
export const asksIdle = (request: Request) => new URL(request.url).searchParams.get('view') === 'idle';

/**
 * The handler that answers a stats read with the idle time.
 * @param answer The idle time answered.
 */
export const idleHandlers = (answer: StatsIdle) => [http.get('/api/stats', ({ request }) => idleAnswer(request, answer))];

/**
 * The handler that says what the factory a page asks about is doing: `state` for the last `minutes`, or that nobody looked lately.
 * @param state What it is doing, or null where nobody looked.
 * @param minutes How long it has been.
 */
export const activityHandlers = (state: NonNullable<Of['now']>['state'] | null, minutes = 42) => [
  http.get('/api/stats', ({ request }) => {
    const factory = new URL(request.url).searchParams.get('ofFactory') ?? 'nemia';
    const now = state === null ? null : { state, since: new Date(Date.now() - minutes * 60_000 - 1_000).toISOString() };
    return idleAnswer(request, { ...idleWeek, factories: [{ factory, ...idleWeek.total, now }] });
  }),
];
