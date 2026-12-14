/**
 * What the Checks tab of a factory's Stats page reads, typed by `objects`: the `checks` view of a week, of a range that counted
 * nothing, and the handler that answers `GET /api/stats` for that view alone and lets every other view fall through.
 */
import { http, HttpResponse } from 'msw';
import type { StatsChecks } from 'objects';
import { refusal } from './refusal';

const MINUTE = 60_000;
const SECOND = 1000;

/**
 * A week of two workflows' checks: slow ones that fail, one that failed once, three that always pass quickly, and each step's checks
 * together.
 */
export const statsChecksWeek = {
  view: 'checks',
  from: '2026-12-05',
  to: '2026-12-11',
  filters: { factory: 'nemia' },
  unreadable: [],
  before: { from: '2026-11-28', to: '2026-12-04' },
  checks: [
    { workflow: 'build', step: 'implement', check: 'ci', count: 190, medianMs: 9 * MINUTE, p90Ms: 22 * MINUTE, refused: 0.56, before: { count: 310, refused: 0.31 } },
    { workflow: 'build', step: 'implement', check: 'local', count: 190, medianMs: 3 * MINUTE, p90Ms: 8 * MINUTE, refused: 0.29, before: { count: 310, refused: 0.22 } },
    { workflow: 'build', step: 'implement', check: 'probe', count: 120, medianMs: 4 * SECOND, p90Ms: 7 * SECOND, refused: 0, before: { count: 200, refused: 0 } },
    { workflow: 'build', step: 'implement', check: 'parts', count: 120, medianMs: 2 * SECOND, p90Ms: 5 * SECOND, refused: 0, before: null },
    { workflow: 'build', step: 'implement', check: 'pictures', count: 90, medianMs: 6 * SECOND, p90Ms: 9 * SECOND, refused: 0, before: null },
    { workflow: 'quick', step: 'implement', check: 'ci', count: 80, medianMs: 7 * MINUTE, p90Ms: 15 * MINUTE, refused: 0.4, before: { count: 100, refused: 0.35 } },
    { workflow: 'quick', step: 'implement', check: 'local', count: 80, medianMs: 2 * MINUTE, p90Ms: 5 * MINUTE, refused: 0.1, before: null },
    { workflow: 'build', step: 'land', check: 'turn', count: 83, medianMs: 30 * SECOND, p90Ms: 2 * MINUTE, refused: 0.02, before: { count: 90, refused: 0 } },
    { workflow: 'build', step: 'land', check: 'merged', count: 83, medianMs: 12 * SECOND, p90Ms: 40 * SECOND, refused: 0, before: null },
    { workflow: 'build', step: 'implement', check: null, count: 400, medianMs: 6 * MINUTE, p90Ms: 22 * MINUTE, refused: 0.42, before: { count: 600, refused: 0.26 } },
    { workflow: 'quick', step: 'implement', check: null, count: 160, medianMs: 4 * MINUTE, p90Ms: 15 * MINUTE, refused: 0.25, before: { count: 200, refused: 0.2 } },
    { workflow: 'build', step: 'land', check: null, count: 166, medianMs: 20 * SECOND, p90Ms: 2 * MINUTE, refused: 0.01, before: null },
  ],
} satisfies StatsChecks;

/** A range that counted nothing: no row, and no window before. */
export const statsChecksEmpty = { ...statsChecksWeek, checks: [], before: null } satisfies StatsChecks;

/**
 * The handler of the `checks` view: `GET /api/stats?view=checks` answered as `answer` says, with the range the request asks for; any other
 * view gets no response from it, so the next handler answers.
 * @param answer The view the read answers.
 */
export const statsChecksHandlers = (answer: StatsChecks | 'out' | 'refused') => [
  http.get('/api/stats', ({ request }) => {
    const asked = new URL(request.url).searchParams;
    if (asked.get('view') !== 'checks') return undefined;
    if (answer === 'out') return new Promise<never>(() => {});
    if (answer === 'refused') return HttpResponse.json(refusal(500, 'the store could not be read: run nemia doctor'), { status: 500 });
    return HttpResponse.json({ ...answer, from: asked.get('from') ?? answer.from, to: asked.get('to') ?? answer.to });
  }),
];
