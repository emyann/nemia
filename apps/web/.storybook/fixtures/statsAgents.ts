/**
 * What the Agents tab of a factory's Stats page reads, typed by `objects`: a week of seven rows (six agents and the steps that name none),
 * a range that counted nothing, and the handlers that answer `GET /api/stats` with them, or leave the read out or refused.
 */
import { http, HttpResponse } from 'msw';
import type { StatsAgents } from 'objects';
import { refusal } from './refusal';

/** A command longer than any column, which the panel breaks inside its own line. */
const LONG_COMMAND = "git -C ../../very/long/path/to/the/repository/worktrees/run-0123456789 log --format='%H %an %ae %s' --since=2026-11-01 --until=2026-12-11 --author=someone --grep=pattern --no-merges --first-parent --stat --patch --follow -- apps/web/src/components/stats/StatsAgents.tsx apps/web/src/components/stats/StatsAgents.stories.tsx apps/web/test/e2e/pages/stats.ts apps/web/src/lib/statsAgents.ts packages/objects/src/stats-views.ts".padEnd(300, ' x');

/** A week of a factory whose agents ran 5 to 12 Dec, each with its window before, as the target draws it. */
export const statsAgentsWeek = {
  view: 'agents',
  from: '2026-12-05',
  to: '2026-12-11',
  filters: { factory: 'acme' },
  unreadable: [],
  before: { from: '2026-11-28', to: '2026-12-04' },
  agents: [
    {
      agent: 'interviewer',
      steps: ['intake'],
      tries: 49,
      costUsd: 118,
      deniedPerTry: 2.62,
      skillsPerTry: 1.2,
      denials: [
        {
          call: 'Bash',
          count: 90,
          runs: 31,
          commands: [
            { command: 'cd apps/web', count: 41, runs: 18 },
            { command: 'git status --short', count: 22, runs: 12 },
            { command: LONG_COMMAND, count: 3, runs: 2 },
          ],
        },
        { call: 'Write', count: 24, runs: 9, commands: [] },
        { call: 'WebFetch', count: 1, runs: 1, commands: [] },
      ],
      skills: [
        { skill: 'grilling', tries: 40, offered: 49 },
        { skill: 'grill-me', tries: 19, offered: null },
      ],
      before: { tries: 60, costUsd: 130, deniedPerTry: 0.88, skillsPerTry: 1.4 },
    },
    {
      agent: 'designer',
      steps: ['design'],
      tries: 80,
      costUsd: 221,
      deniedPerTry: 0.47,
      skillsPerTry: 2.1,
      denials: [{ call: 'Bash', count: 38, runs: 20, commands: [{ command: 'npm test', count: 20, runs: 11 }] }],
      skills: [{ skill: 'change-a-contract', tries: 70, offered: 80 }],
      before: { tries: 90, costUsd: 200, deniedPerTry: 0.5, skillsPerTry: 2 },
    },
    {
      agent: 'implementer',
      steps: ['implement', 'quick'],
      tries: 370,
      costUsd: 930,
      deniedPerTry: 0.45,
      skillsPerTry: 1.8,
      denials: [{ call: 'Bash', count: 166, runs: 60, commands: [{ command: 'cd apps/web', count: 41, runs: 30 }] }],
      skills: [
        { skill: 'implement-a-change', tries: 360, offered: 370 },
        { skill: 'look', tries: 1, offered: 370 },
      ],
      before: { tries: 300, costUsd: 800, deniedPerTry: 0.4, skillsPerTry: 1.8 },
    },
    {
      agent: 'reviewer',
      steps: ['review'],
      tries: 147,
      costUsd: 205,
      deniedPerTry: 0.2,
      skillsPerTry: 0.9,
      denials: [{ call: 'Bash', count: 29, runs: 15, commands: [{ command: 'git log --oneline', count: 9, runs: 5 }] }],
      skills: [],
      before: { tries: 140, costUsd: 210, deniedPerTry: 0.25, skillsPerTry: 1 },
    },
    {
      agent: 'shipper',
      steps: ['land'],
      tries: 83,
      costUsd: 22,
      deniedPerTry: 0,
      skillsPerTry: null,
      denials: [],
      skills: [],
      before: { tries: 80, costUsd: 20, deniedPerTry: 0, skillsPerTry: null },
    },
    {
      agent: 'greeter',
      steps: ['door'],
      tries: 12,
      costUsd: null,
      deniedPerTry: null,
      skillsPerTry: null,
      denials: [],
      skills: [],
      before: null,
    },
    { agent: null, steps: ['probe'], tries: 5, costUsd: 1, deniedPerTry: null, skillsPerTry: null, denials: [], skills: [], before: null },
  ],
  marks: [
    { day: '2026-12-09', kind: 'agent', name: 'reviewer', run: 'r-1', since: 'r-0' },
    { day: '2026-12-07', kind: 'agent', name: 'interviewer', run: 'r-2', since: 'r-0' },
    { day: '2026-12-06', kind: 'agent', name: 'interviewer', run: 'r-3', since: 'r-0' },
    { day: '2026-12-06', kind: 'skill', name: 'write-a-spec', run: 'r-3', since: 'r-0' },
  ],
} satisfies StatsAgents;

/** A range that counted nothing: no row, no window before. */
export const statsAgentsEmpty = { ...statsAgentsWeek, before: null, agents: [], marks: [] } satisfies StatsAgents;

/** A UTC day, `YYYY-MM-DD`, moved by `days` days. */
const shifted = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * `view` as it reads for the range a request asks: its days and marks moved by the days the request's last day is from its own, so the
 * page's window (worked out from the clock) holds the days the fixture draws.
 */
const askedFor = (view: StatsAgents, from: string | null, to: string | null) => {
  const by = to === null ? 0 : Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${view.to}T00:00:00Z`)) / 86_400_000);
  return {
    ...view,
    from: from ?? view.from,
    to: to ?? view.to,
    before: view.before === null ? null : { from: shifted(view.before.from, by), to: shifted(view.before.to, by) },
    marks: view.marks.map((mark) => ({ ...mark, day: shifted(mark.day, by) })),
  } satisfies StatsAgents;
};

/** What a story's agents read does: answers `answer`, never answers (`'out'`), or is refused with a 500 (`'refused'`). */
export type StatsAgentsAnswer = StatsAgents | 'out' | 'refused';

/**
 * The handlers of the Agents tab's read: `GET /api/stats` answered as `answer` says.
 * @param answer What the read does.
 */
export const statsAgentsHandlers = (answer: StatsAgentsAnswer) => [
  http.get('/api/stats', ({ request }) => {
    const asked = new URL(request.url).searchParams;
    return answer === 'out'
      ? new Promise<never>(() => {})
      : answer === 'refused'
        ? HttpResponse.json(refusal(500, 'the store could not be read: run acme doctor'), { status: 500 })
        : HttpResponse.json(askedFor(answer, asked.get('from'), asked.get('to')));
  }),
];
